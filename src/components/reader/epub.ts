import JSZip from 'jszip';
import postcss from 'postcss';

export type EpubImage = { paragraph: number; run: number; alt: string; src: string };
export type EpubStyle = Record<string, string>;
export type EpubRun = { text: string; bold: boolean; italic: boolean; style?: EpubStyle };
export type EpubChapter = { title: string; paragraphs: string[]; paragraphStyles: EpubStyle[]; runs: EpubRun[][]; images: EpubImage[] };

function xml(source: string): Document {
  if (/<!DOCTYPE[^>]*\[/i.test(source)) throw new Error('Unsupported XML declaration');
  const document = new DOMParser().parseFromString(source.replace(/<!DOCTYPE[^>]*>/gi, ''), 'application/xml');
  if (document.getElementsByTagName('parsererror').length) throw new Error('Invalid XML');
  return document;
}
function elements(root: ParentNode, name: string): Element[] {
  return Array.from(root.querySelectorAll('*')).filter(element => element.localName === name);
}
function resolve(base: string, relative: string): string {
  const value = decodeURIComponent(relative.split('#')[0]);
  if (!value || /^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('/') || value.includes('\\')) throw new Error('Invalid EPUB path');
  const parts = base.split('/').slice(0, -1);
  for (const item of value.split('/')) {
    if (item === '..') { if (!parts.length) throw new Error('Invalid EPUB path'); parts.pop(); }
    else if (item && item !== '.') parts.push(item);
  }
  return parts.join('/');
}
function safeText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  if (['script', 'style', 'iframe', 'object', 'svg', 'math'].includes((node as Element).localName.toLowerCase())) return '';
  return Array.from(node.childNodes).map(safeText).join('');
}

function sanitizedSvg(bytes: Uint8Array, imageSources: Map<string, string>): Uint8Array | null {
  let source: Document;
  try { source = xml(new TextDecoder().decode(bytes)); } catch { return null; }
  if (source.documentElement?.localName !== 'svg') return null;
  const tags = new Set(['svg', 'g', 'defs', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'title', 'desc', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'image']);
  const attrs = new Set(['viewBox', 'preserveAspectRatio', 'width', 'height', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'd', 'points', 'fill', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity', 'transform', 'id', 'offset', 'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform', 'clip-path', 'font-size', 'text-anchor']);
  const document = documentForSvg();
  let count = 0, shapes = 0;
  const copy = (input: Element, depth = 0): Element | null => {
    if (depth > 128) { count = 10001; return null; }
    if (!tags.has(input.localName) || ++count > 10000) return null;
    const href = input.localName === 'image' ? (input.getAttribute('href') ?? input.getAttributeNS('http://www.w3.org/1999/xlink', 'href')) : null;
    if (input.localName === 'image' && (!href || !imageSources.has(href))) return null;
    const output = document.createElementNS('http://www.w3.org/2000/svg', input.localName);
    if (href) output.setAttribute('href', imageSources.get(href)!);
    if (['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'image'].includes(input.localName)) shapes++;
    for (const attribute of Array.from(input.attributes)) {
      const value = attribute.value.trim();
      if (!attrs.has(attribute.name) || !value || value.length > 8192 || /[<>;@\\]|(?:https?:|data:|javascript:|expression)/i.test(value)) continue;
      if (/url\s*\(/i.test(value) && !/^url\(#[a-z0-9_.:-]+\)$/i.test(value)) continue;
      output.setAttribute(attribute.name, value);
    }
    for (const child of Array.from(input.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE) { const safe = copy(child as Element, depth + 1); if (safe) output.appendChild(safe); }
      else if (child.nodeType === Node.TEXT_NODE && ['text', 'tspan', 'title', 'desc'].includes(input.localName)) output.appendChild(document.createTextNode(child.textContent ?? ''));
    }
    return output;
  };
  const root = copy(source.documentElement);
  if (!root || !shapes || count > 10000) return null;
  return new TextEncoder().encode(new XMLSerializer().serializeToString(root));
}
function documentForSvg(): Document { return document.implementation.createDocument('http://www.w3.org/2000/svg', null); }

function rasterMime(bytes: Uint8Array): string | null {
  const signature = Array.from(bytes.slice(0, 12));
  return signature.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10' ? 'image/png' :
    signature.slice(0, 3).join(',') === '255,216,255' ? 'image/jpeg' :
    String.fromCharCode(...signature.slice(0, 6)) === 'GIF87a' || String.fromCharCode(...signature.slice(0, 6)) === 'GIF89a' ? 'image/gif' :
    String.fromCharCode(...signature.slice(0, 4)) === 'RIFF' && String.fromCharCode(...signature.slice(8, 12)) === 'WEBP' ? 'image/webp' : null;
}
function dataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  return 'data:' + mime + ';base64,' + btoa(binary);
}

type StyleDeclaration = { value: string; important: boolean };
type StyleDeclarations = Record<string, StyleDeclaration>;
type StyleRule = { selector: string; style: StyleDeclarations; specificity: [number, number, number] };
function safeStyle(property: string, raw: string): [string, string] | null {
  const value = raw.trim().toLowerCase();
  if (!value || value.length > 128 || /[\\;@<>]|url\s*\(|(?:expression|javascript|var\s*\(|calc\s*\()/i.test(value)) return null;
  const colors = ['color', 'background-color'];
  const lengths = ['font-size', 'text-indent', 'line-height', 'letter-spacing', 'word-spacing', 'margin-top', 'margin-bottom', 'padding-left'];
  let valid = false;
  if (colors.includes(property)) valid = /^(?:#[0-9a-f]{3,8}|[a-z]+|rgba?\([0-9.,%\s]+\)|hsla?\([0-9.,%\s]+\))$/i.test(value);
  else if (lengths.includes(property)) {
    const match = /^(-?(?:\d+(?:\.\d+)?|\.\d+))(px|pt|em|rem|%)?$/.exec(value);
    const maximum = match?.[2] === 'em' || match?.[2] === 'rem' ? 5 : match?.[2] === '%' ? 300 : 200;
    valid = !!match && Math.abs(Number(match[1])) <= maximum;
    if (value === 'normal' && ['line-height', 'letter-spacing', 'word-spacing'].includes(property)) valid = true;
  }
  else if (property === 'font-weight') valid = /^(normal|bold|bolder|lighter|[1-9]00)$/.test(value);
  else if (property === 'font-style') valid = /^(normal|italic|oblique)$/.test(value);
  else if (property === 'text-align') valid = /^(left|right|center|justify|start|end)$/.test(value);
  else if (property === 'text-decoration') valid = /^(none|underline|line-through|overline)$/.test(value);
  else if (property === 'white-space') valid = /^(normal|pre|pre-wrap|pre-line)$/.test(value);
  else if (property === 'font-family') valid = /^[a-z0-9 ,'"]+$/i.test(value);
  if (!valid) return null;
  return [property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), value];
}
function declarations(source: string): StyleDeclarations {
  const style: StyleDeclarations = {};
  try {
    const rule = postcss.parse('x{' + source + '}').first;
    if (rule?.type === 'rule') rule.each(node => {
      if (node.type === 'decl') {
        const item = safeStyle(node.prop.toLowerCase(), node.value);
        if (item && (!style[item[0]]?.important || node.important)) style[item[0]] = { value: item[1], important: !!node.important };
      }
    });
  } catch { /* Ignore malformed styles. */ }
  return style;
}
function styleRules(source: string): StyleRule[] {
  const rules: StyleRule[] = [];
  try {
    postcss.parse(source).each(node => {
      if (node.type !== 'rule' || node.selector.length > 256 || !/^[a-z0-9_\s.#*>+~,\-\[\]="' ]+$/i.test(node.selector)) return;
      const style = declarations(node.nodes.map(child => child.toString()).join(';'));
      for (const selector of node.selector.split(',')) {
        if (rules.length >= 256 || (selector.match(/[>+~]|\s+/g)?.length ?? 0) > 4) continue;
        const withoutAttributes = selector.replace(/\[[^\]]*\]/g, '');
        const ids = (withoutAttributes.match(/#[a-z0-9_-]+/gi) ?? []).length;
        const classes = (withoutAttributes.match(/\.[a-z0-9_-]+/gi) ?? []).length + (selector.match(/\[[^\]]*\]/g) ?? []).length;
        const elements = (withoutAttributes.match(/(?:^|[\s>+~])\s*[a-z][a-z0-9_-]*/gi) ?? []).length;
        rules.push({ selector: selector.trim(), style, specificity: [ids, classes, elements] });
      }
    });
  } catch { /* Ignore malformed stylesheets. */ }
  return rules;
}

type ImageSource = { paragraph: number; run: number; source?: string; inline?: string; alt: string };
function textBlocks(root: Element, rules: StyleRule[]): { paragraphs: string[]; paragraphStyles: EpubStyle[]; runs: EpubRun[][]; images: ImageSource[] } {
  const result: string[] = [];
  const images: ImageSource[] = [];
  let buffer = '';
  let currentRuns: EpubRun[] = [];
  const runs: EpubRun[][] = [];
  const paragraphStyles: EpubStyle[] = [];
  let blockStyle: EpubStyle = {};
  const flush = () => { const text = buffer.replace(/\s+/g, ' ').trim(); if (text) { result.push(text); runs.push(currentRuns); paragraphStyles.push(blockStyle); } buffer = ''; currentRuns = []; };
  const inheritedProperties = new Set(['color', 'fontWeight', 'fontStyle', 'fontSize', 'fontFamily', 'lineHeight', 'letterSpacing', 'wordSpacing', 'textAlign', 'textIndent', 'whiteSpace']);
  const visit = (node: Node, bold = false, italic = false, inherited: EpubStyle = {}) => {
    if (node.nodeType === Node.TEXT_NODE) { const text = node.textContent ?? ''; buffer += text; currentRuns.push({ text, bold, italic, ...(Object.keys(inherited).length ? { style: inherited } : {}) }); return; }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tag = (node as Element).localName.toLowerCase();
    if (tag === 'svg') { images.push({ paragraph: result.length, run: currentRuns.length, inline: new XMLSerializer().serializeToString(node), alt: (node as Element).getAttribute('aria-label') ?? '' }); return; }
    if (['script', 'style', 'iframe', 'object', 'math'].includes(tag)) return;
    if (tag === 'img') { const source = (node as Element).getAttribute('src'); if (source) images.push({ paragraph: result.length, run: currentRuns.length, source, alt: (node as Element).getAttribute('alt') ?? '' }); return; }
    if (tag === 'br') { flush(); return; }
    const element = node as Element;
    const style = Object.fromEntries(Object.entries(inherited).filter(([key]) => inheritedProperties.has(key)));
    const winners: Record<string, { value: string; priority: number[] }> = {};
    const apply = (items: StyleDeclarations, specificity: [number, number, number], inline: boolean) => {
      for (const [key, item] of Object.entries(items)) {
        const priority = [Number(item.important), Number(inline), ...specificity];
        const previous = winners[key]?.priority;
        let comparison = 0;
        if (previous) for (let i = 0; i < priority.length; i++) { if (priority[i] !== previous[i]) { comparison = priority[i] - previous[i]; break; } }
        if (!previous || comparison >= 0) winners[key] = { value: item.value, priority };
      }
    };
    for (const rule of rules) { try { if (element.matches(rule.selector)) apply(rule.style, rule.specificity, false); } catch { /* Ignore unsupported selectors. */ } }
    const inlineStyle = element.getAttribute('style');
    if (inlineStyle) apply(declarations(inlineStyle), [0, 0, 0], true);
    for (const [key, item] of Object.entries(winners)) style[key] = item.value;
    const previousBlockStyle = blockStyle;
    const block = ['p', 'div', 'section', 'article', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre'].includes(tag);
    if (block) { flush(); blockStyle = style; }
    Array.from(node.childNodes).forEach(child => visit(child, bold || ['strong', 'b'].includes(tag), italic || ['em', 'i'].includes(tag), style));
    if (block) { flush(); blockStyle = previousBlockStyle; }
  };
  visit(root); flush(); return { paragraphs: result, paragraphStyles, runs, images };
}

type ZipStream = { on(event: 'data' | 'error' | 'end', callback: (...args: any[]) => void): ZipStream; pause(): ZipStream; resume(): ZipStream };
async function readBytes(file: JSZip.JSZipObject, limit: number): Promise<Uint8Array> {
  const declared = (file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
  if (!Number.isSafeInteger(declared) || declared! < 0 || declared! > limit) throw new Error('EPUB entry too large');
  const stream = (file as unknown as { internalStream(type: string): ZipStream }).internalStream('uint8array');
  return new Promise((resolve, reject) => {
    let length = 0;
    const chunks: Uint8Array[] = [];
    let stopped = false;
    stream.on('data', (chunk: Uint8Array) => {
      if (stopped) return;
      length += chunk.length;
      if (length > limit || length > declared!) { stopped = true; stream.pause(); reject(new Error('Invalid EPUB entry size')); return; }
      chunks.push(chunk);
    }).on('error', (error: Error) => { if (!stopped) { stopped = true; reject(error); } }).on('end', () => {
      if (stopped) return;
      if (length !== declared) { reject(new Error('Invalid EPUB entry size')); return; }
      const result = new Uint8Array(length);
      let offset = 0;
      for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
      resolve(result);
    }).resume();
  });
}
async function readText(file: JSZip.JSZipObject, limit: number): Promise<string> {
  return new TextDecoder().decode(await readBytes(file, limit));
}

export async function readEpub(data: ArrayBuffer): Promise<EpubChapter[]> {
  if (!data.byteLength || data.byteLength > 50 * 1024 * 1024) throw new Error('Invalid EPUB size');
  const zip = await JSZip.loadAsync(data);
  if (Object.keys(zip.files).length > 10000) throw new Error('Too many EPUB entries');
  const container = zip.file('META-INF/container.xml');
  if (!container) throw new Error('Missing EPUB container');
  const rootFile = elements(xml(await readText(container, 256 * 1024)), 'rootfile')[0]?.getAttribute('full-path');
  if (!rootFile) throw new Error('Missing EPUB package');
  const packagePath = resolve('root', rootFile);
  const packageFile = zip.file(packagePath);
  if (!packageFile) throw new Error('Missing EPUB package');
  const metadata = xml(await readText(packageFile, 5 * 1024 * 1024));
  const items = elements(metadata, 'item');
  const manifest = new Map(items.map(item => [item.getAttribute('id'), item.getAttribute('href')]));
  const titles = new Map<string, string>();
  const nav = items.find(item => (item.getAttribute('properties') ?? '').split(/\s+/).includes('nav'));
  const navHref = nav?.getAttribute('href');
  if (navHref) {
    try {
      const navPath = resolve(packagePath, navHref);
      const navFile = zip.file(navPath);
      if (navFile) {
        const navDocument = xml(await readText(navFile, 5 * 1024 * 1024));
        const toc = elements(navDocument, 'nav').find(element => (element.getAttributeNS('http://www.idpf.org/2007/ops', 'type') ?? '').split(/\s+/).includes('toc'));
        if (toc) for (const link of elements(toc, 'a')) {
          const href = link.getAttribute('href');
          const title = safeText(link).replace(/\s+/g, ' ').trim().slice(0, 120);
          if (!href || !title) continue;
          try { const path = resolve(navPath, href); if (!titles.has(path)) titles.set(path, title); } catch { /* Ignore external or malformed navigation. */ }
        }
      }
    } catch { /* A broken optional table of contents must not block reading. */ }
  }
  const spine = elements(metadata, 'itemref');
  if (!spine.length || spine.length > 5000) throw new Error('Invalid EPUB spine');
  const chapters: EpubChapter[] = [];
  let totalText = 0;
  let imageBytes = 0;
  let imageReferences = 0;
  const rejectedImages = new Set<string>();
  async function prepareSvg(source: Uint8Array, base: string): Promise<Uint8Array | null> {
    let document: Document;
    try { document = xml(new TextDecoder().decode(source)); } catch { return null; }
    const sources = new Map<string, string>();
    for (const element of elements(document, 'image').slice(0, 20)) {
      const href = element.getAttribute('href') ?? element.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      if (!href || sources.has(href)) continue;
      try {
        const resource = zip.file(resolve(base, href));
        if (!resource) continue;
        const size = (resource as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
        if (!Number.isSafeInteger(size) || size! < 0 || size! > 5 * 1024 * 1024 || imageBytes + size! > 30 * 1024 * 1024) continue;
        const bytes = await readBytes(resource, 5 * 1024 * 1024);
        const mime = rasterMime(bytes);
        if (!mime) continue;
        imageBytes += bytes.length;
        sources.set(href, dataUrl(bytes, mime));
      } catch { /* Ignore unsafe or invalid embedded resources. */ }
    }
    return sanitizedSvg(source, sources);
  }
  for (const item of spine) {
    const href = manifest.get(item.getAttribute('idref'));
    if (!href) throw new Error('Missing EPUB chapter');
    const chapterPath = resolve(packagePath, href);
    const file = zip.file(chapterPath);
    if (!file) throw new Error('Missing EPUB chapter');
    const document = xml(await readText(file, 10 * 1024 * 1024));
    const body = elements(document, 'body')[0];
    if (!body) throw new Error('Invalid EPUB chapter');
    const rules: StyleRule[] = [];
    for (const element of Array.from(document.querySelectorAll('*'))) {
      if (rules.length >= 256) break;
      if (element.localName === 'style') rules.push(...styleRules((element.textContent ?? '').slice(0, 1024 * 1024)).slice(0, 256 - rules.length));
      if (element.localName === 'link' && (element.getAttribute('rel') ?? '').toLowerCase().split(/\s+/).includes('stylesheet')) {
        try {
          const css = zip.file(resolve(chapterPath, element.getAttribute('href') ?? ''));
          if (css) rules.push(...styleRules(await readText(css, 1024 * 1024)).slice(0, 256 - rules.length));
        } catch { /* Ignore inaccessible or invalid stylesheets. */ }
      }
    }
    const blocks = textBlocks(body, rules);
    const paragraphs = blocks.paragraphs;
    const images: EpubImage[] = [];
    for (const image of blocks.images) {
      if (++imageReferences > 10000) break;
      let bytes: Uint8Array;
      let svg: Uint8Array | null = null;
      if (image.inline) {
        const source = new TextEncoder().encode(image.inline);
        if (source.length > 5 * 1024 * 1024) continue;
        svg = await prepareSvg(source, chapterPath);
        if (!svg) continue;
        bytes = svg;
      } else {
        let imagePath: string;
        try { imagePath = resolve(chapterPath, image.source ?? ''); } catch { continue; }
        if (rejectedImages.has(imagePath)) continue;
        const resource = zip.file(imagePath);
        if (!resource) { rejectedImages.add(imagePath); continue; }
        const length = (resource as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
        if (!Number.isSafeInteger(length) || length! < 0 || length! > 5 * 1024 * 1024 || imageBytes + length! > 30 * 1024 * 1024) { rejectedImages.add(imagePath); continue; }
        bytes = await readBytes(resource, 5 * 1024 * 1024);
        if (/\.svg$/i.test(imagePath)) { svg = await prepareSvg(bytes, imagePath); if (!svg) { rejectedImages.add(imagePath); continue; } bytes = svg; }
      }
      if (imageBytes + bytes.length > 30 * 1024 * 1024) continue;
      const mime = svg ? 'image/svg+xml' : rasterMime(bytes);
      if (!mime) continue;
      imageBytes += bytes.length;
      const paragraph = Math.max(0, Math.min(image.paragraph, paragraphs.length - 1));
      const run = image.paragraph >= paragraphs.length ? (blocks.runs[paragraph]?.length ?? 0) : image.run;
      images.push({ paragraph, run, alt: image.alt, src: dataUrl(bytes, mime) });
    }
    if (!paragraphs.length && images.length) { paragraphs.push(''); blocks.runs.push([]); blocks.paragraphStyles.push({}); }
    totalText += paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0);
    if (totalText > 20_000_000) throw new Error('EPUB text too large');
    const heading = Array.from(body.querySelectorAll('*')).find(element => /^h[1-6]$/i.test(element.localName));
    chapters.push({ title: titles.get(chapterPath) || (heading && safeText(heading).trim().slice(0, 120)) || `Chapter ${chapters.length + 1}`, paragraphs, paragraphStyles: blocks.paragraphStyles, runs: blocks.runs, images });
  }
  if (!totalText && !imageBytes) throw new Error('EPUB contains no readable text');
  return chapters;
}
