import JSZip from 'jszip';
import { maxBookBytes } from './bookFile';
import { sanitizeMarkup } from './epubSanitize';

function decode(data: ArrayBuffer) {
  const bytes = new Uint8Array(data);
  if (bytes[0] === 0xff || bytes[1] === 0) return new TextDecoder('utf-16le').decode(data);
  if (bytes[0] === 0xfe || bytes[0] === 0) return new TextDecoder('utf-16be').decode(data);
  const header = new TextDecoder().decode(bytes.subarray(0, 512));
  const encoding = /^<\?xml\s[^?]*encoding\s*=\s*["']([^"']+)/i.exec(header)?.[1];

  return new TextDecoder(encoding, { fatal: true }).decode(data);
}

function escapeXml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function xhtml(body: string) {
  return `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
    <head><title>FB2</title></head><body>${body}</body></html>`;
}

const tags = new Map(
  Object.entries({
    section: 'section',
    title: 'header',
    subtitle: 'h3',
    p: 'p',
    v: 'div',
    stanza: 'div',
    strong: 'strong',
    emphasis: 'em',
    strikethrough: 's',
    sub: 'sub',
    sup: 'sup',
    code: 'code',
    cite: 'blockquote',
    epigraph: 'blockquote',
    'text-author': 'p',
    table: 'table',
    tr: 'tr',
    td: 'td',
    th: 'th',
  }),
);

// Generate all paths and anchors locally and sanitize chapters before packaging them for EPUB.js.
export async function fb2ToEpub(data: ArrayBuffer) {
  if (data.byteLength > maxBookBytes) throw new Error('Invalid FB2 size');
  const xml = decode(data);
  if (xml.includes('<!DOCTYPE')) throw new Error('Invalid FB2 declaration');
  const root = new DOMParser().parseFromString(xml, 'application/xml').documentElement;
  if (root.localName !== 'FictionBook') throw new Error('Invalid FB2');
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip');
  zip.file(
    'META-INF/container.xml',
    `<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
    <rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
  );
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
  ];
  const spine: string[] = [];
  const toc: string[] = [];
  const chapters: Element[][] = [];
  const images = new Map<string, string>();
  const anchors = new Map<Element, string>();
  const links = new Map<string, string>();
  for (const child of root.children) {
    if (child.localName === 'binary' && child.id) {
      const type = child.getAttribute('content-type')?.toLowerCase();
      if (!type || !/^image\/(jpeg|png|gif|webp)$/.test(type) || images.has('#' + child.id))
        continue;
      const base64 = (child.textContent ?? '').replace(/\s/g, '');
      if (!base64 || base64.length % 4 || !/^[a-z0-9+/]+={0,2}$/i.test(base64)) continue;
      const id = 'img' + images.size;
      const path = id + '.' + type.slice(6);
      images.set('#' + child.id, path);
      zip.file(path, base64, { base64: true });
      manifest.push(`<item id="${id}" href="${path}" media-type="${type}"/>`);
    }

    if (child.localName !== 'body') continue;
    // A notes body can contain thousands of short sections. Group them into fewer spine entries.
    const groupSize = Math.ceil(child.childElementCount / 1000);
    let chapter: Element[] = [];
    let sections = 0;
    for (let element = child.firstElementChild; element; element = element.nextElementSibling) {
      chapter.push(element);
      if (element.localName === 'section' && ++sections === groupSize) {
        chapters.push(chapter);
        chapter = [];
        sections = 0;
      }
    }

    if (sections) chapters.push(chapter);
  }

  if (!chapters.length) throw new Error('Missing FB2 sections');

  // Resolve forward references (including links to a separate notes body) before rendering.
  function indexAnchors(element: Element, index: number) {
    if (element.id || element.localName === 'section') {
      const anchor = 'ref' + anchors.size;
      anchors.set(element, anchor);
      if (element.id) links.set('#' + element.id, `c${index}.xhtml#${anchor}`);
    }

    for (let child = element.firstElementChild; child; child = child.nextElementSibling) {
      indexAnchors(child, index);
    }
  }

  chapters.forEach((chapter, index) => chapter.forEach((block) => indexAnchors(block, index)));

  function render(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE)
      return escapeXml(node.textContent ?? '');
    if (!(node instanceof Element)) return '';
    const name = node.localName;
    const href =
      node.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ??
      node.getAttribute('href') ??
      '';
    if (name === 'image') {
      const src = images.get(href);

      return src ? `<img src="${src}" alt=""/>` : '';
    }

    if (name === 'empty-line') return '<br/>';
    const text = Array.from(node.childNodes, render).join('');
    const anchor = anchors.get(node);
    const id = anchor ? ` id="${anchor}"` : '';
    const link = name === 'a' && links.get(href);
    if (link) return `<a${id} href="${link}">${text}</a>`;
    const tag =
      node.parentElement?.localName === 'title' && name === 'p' ? 'h2' : (tags.get(name) ?? 'span');

    return `<${tag}${id}>${text}</${tag}>`;
  }

  function navigation(section: Element, path: string): string {
    const children = Array.from(section.children);
    const title = children.find((node) => node.localName === 'title');
    const label = title
      ? Array.from(title.children, (p) => p.textContent)
          .join(' ')
          .trim()
      : '';
    const nested = children
      .filter((node) => node.localName === 'section')
      .map((node) => navigation(node, path))
      .join('');
    if (!label) return nested;

    return `<li><a href="${path}#${anchors.get(section)}">${escapeXml(label)}</a>${nested ? '<ol>' + nested + '</ol>' : ''}</li>`;
  }

  chapters.forEach((chapter, index) => {
    const id = 'c' + index;
    const path = id + '.xhtml';
    for (const block of chapter) {
      if (block.localName === 'section') toc.push(navigation(block, path));
    }

    manifest.push(`<item id="${id}" href="${path}" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="${id}"/>`);
    zip.file(path, sanitizeMarkup(xhtml(chapter.map(render).join('')), false, true));
  });
  zip.file('nav.xhtml', xhtml(`<nav epub:type="toc"><ol>${toc.join('')}</ol></nav>`));
  zip.file(
    'book.opf',
    `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
    <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">fb2</dc:identifier>
    <dc:title>FB2</dc:title><dc:language>und</dc:language></metadata>
    <manifest>${manifest.join('')}</manifest><spine>${spine.join('')}</spine></package>`,
  );

  return zip.generateAsync({ type: 'arraybuffer' });
}
