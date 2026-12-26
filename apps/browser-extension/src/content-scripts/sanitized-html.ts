import { isSensitiveField, redact, safeUrl } from './sensitive-data';

const MAX_DEPTH = 5;
const MAX_CHILDREN = 25;
const MAX_LENGTH = 4_000;
const omittedElements = 'script, style, noscript, template, iframe, object, embed, canvas, svg';
const safeAttributes = new Set([
  'id',
  'class',
  'type',
  'role',
  'name',
  'for',
  'alt',
  'title',
  'placeholder',
  'disabled',
  'required',
  'colspan',
  'rowspan',
  'scope',
]);

export function sanitizedHtml(
  element: Element,
  options: { includeText: boolean; redaction: boolean },
): string | undefined {
  const html = serialize(element, 0, options);
  return html.length > MAX_LENGTH ? undefined : html;
}

function serialize(
  element: Element,
  depth: number,
  options: { includeText: boolean; redaction: boolean },
): string {
  const tag = element.tagName.toLowerCase();
  if (element.matches(omittedElements)) {
    return '';
  }
  if (isSensitiveField(element)) {
    return `<${tag} data-redacted></${tag}>`;
  }
  const opening = `<${tag}${serializeAttributes(element, options)}>`;
  if (element.matches('textarea, [contenteditable]')) {
    return `${opening}</${tag}>`;
  }
  if (depth === MAX_DEPTH) {
    return `${opening}…</${tag}>`;
  }
  const children = [...element.childNodes].slice(0, MAX_CHILDREN).map((node) => {
    if (node instanceof Element) {
      return serialize(node, depth + 1, options);
    }
    if (node.nodeType !== Node.TEXT_NODE || !options.includeText) {
      return '';
    }
    return escapeHtml(redact(node.textContent?.replace(/\s+/g, ' ') ?? '', options.redaction));
  });
  return `${opening}${children.join('')}</${tag}>`;
}

function serializeAttributes(
  element: Element,
  { includeText, redaction }: { includeText: boolean; redaction: boolean },
): string {
  const textAttributes = /^(alt|title|placeholder|aria-(label|description|valuetext))$/;
  return [...element.attributes]
    .filter(({ name }) => safeAttributes.has(name) || name.startsWith('aria-') || name === 'href')
    .filter(({ name }) => includeText || !textAttributes.test(name))
    .map(({ name, value }) => {
      const safeValue =
        redact(name === 'href' ? safeUrl((element as HTMLAnchorElement).href) : value, redaction);
      return ` ${name}="${escapeHtml(safeValue)}"`;
    })
    .join('');
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
