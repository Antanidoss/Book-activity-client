import { DOMParser as InertDOMParser, XMLSerializer as InertSerializer } from '@xmldom/xmldom';
import postcss from 'postcss';
import valueParser from 'postcss-value-parser';

function localReference(value: string): boolean {
  const v = value.trim();

  // eslint-disable-next-line no-control-regex -- Control characters are intentionally filtered.
  return !!v && !/[\\\x00-\x20\x7f]/.test(v) && !/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(v);
}

function safeValue(value: string): boolean {
  if (
    // eslint-disable-next-line no-control-regex -- Control characters are intentionally filtered.
    /[\\\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value) ||
    /(?:https?:|data:|javascript:|\/\/)/i.test(value)
  )
    return false;
  let safe = true;
  valueParser(value).walk((node) => {
    if (node.type === 'function' && node.value.toLowerCase() === 'url') {
      const target = valueParser
        .stringify(node.nodes)
        .trim()
        .replace(/^(['"])(.*)\1$/, '$2');
      if (!localReference(target)) safe = false;
    }
  });

  return safe;
}

function cleanCss(source: string): string {
  try {
    const root = postcss.parse(source);
    root.walkAtRules((rule) => {
      const name = rule.name.toLowerCase();
      if (name === 'import') {
        const first = valueParser(rule.params).nodes.find(
          (node) => node.type !== 'space' && node.type !== 'comment',
        );
        const target =
          first?.type === 'string'
            ? first.value
            : first?.type === 'function' && first.value.toLowerCase() === 'url'
              ? valueParser
                  .stringify(first.nodes)
                  .trim()
                  .replace(/^(['"])(.*)\1$/, '$2')
              : '';
        if (!localReference(target) || !safeValue(rule.params)) rule.remove();
      } else if (
        !['font-face', 'media', 'supports', 'page', 'keyframes'].includes(name) ||
        !safeValue(rule.params)
      )
        rule.remove();
    });
    root.walkDecls((decl) => {
      if (!safeValue(decl.value)) decl.remove();
    });

    return root.toString();
  } catch {
    return '';
  }
}

export function sanitizeMarkup(source: string, html = false, neutralizeResources = false): string {
  const parse = (type: 'application/xml' | 'text/html') => {
    let invalid = false;
    const parser = new InertDOMParser({
      onError: (level) => {
        if (level !== 'warning') invalid = true;
      },
    });
    const doc = parser.parseFromString(source, type);
    if (invalid || !doc.documentElement) throw new Error('Invalid EPUB document');

    return doc;
  };

  let doc;
  try {
    doc = parse('application/xml');
  } catch (error) {
    if (!html) throw error;
    doc = parse('text/html');
  }

  const remove = (node: any) => node.parentNode?.removeChild(node);
  const visit = (node: any) => {
    if (node.nodeType === 7 && node.target?.toLowerCase() !== 'xml') {
      remove(node);

      return;
    }

    if (node.nodeType === 10) {
      remove(node);

      return;
    }

    if (node.nodeType === 1) {
      const name = String(node.localName ?? node.nodeName).toLowerCase();
      if (
        ['script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'base', 'form'].includes(name)
      ) {
        remove(node);

        return;
      }

      if (
        name === 'meta' &&
        (node.getAttribute('http-equiv') ?? '').trim().toLowerCase() === 'refresh'
      ) {
        remove(node);

        return;
      }

      if (
        name === 'link' &&
        !(node.getAttribute('rel') ?? '').toLowerCase().split(/\s+/).includes('stylesheet')
      ) {
        remove(node);

        return;
      }

      for (const attr of Array.from(node.attributes as ArrayLike<any>)) {
        const key = String(attr.localName ?? attr.name).toLowerCase();
        if (
          attr.name.toLowerCase().startsWith('data-reader-resource-') ||
          key.startsWith('on') ||
          ['srcset', 'ping', 'action', 'formaction', 'autofocus', 'base'].includes(key)
        )
          node.removeAttributeNode(attr);
        else if (
          ['href', 'src', 'poster', 'data', 'background'].includes(key) &&
          !localReference(attr.value)
        )
          node.removeAttributeNode(attr);
        else if (
          neutralizeResources &&
          (['src', 'poster', 'background'].includes(key) || (key === 'href' && name !== 'a'))
        ) {
          const savedName = attr.name.toLowerCase() === 'xlink:href' ? 'xlink-href' : key;
          node.setAttribute(`data-reader-resource-${savedName}`, attr.value);
          node.removeAttributeNode(attr);
        } else if (key === 'style') {
          const cleaned = cleanCss(`x{${attr.value}}`).replace(/^x\s*\{|\}$/g, '');
          node.setAttribute(attr.name, cleaned);
        } else if (/url\s*\(/i.test(attr.value) && !safeValue(attr.value))
          node.removeAttributeNode(attr);
      }

      if (name === 'style') node.textContent = cleanCss(node.textContent ?? '');
    }

    for (const child of Array.from(node.childNodes ?? [])) visit(child);
  };

  visit(doc);

  return new InertSerializer().serializeToString(doc);
}

export function sanitizeStylesheet(source: string): string {
  return cleanCss(source);
}
