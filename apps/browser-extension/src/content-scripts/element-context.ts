import type { ElementContext, ElementSummary } from '@irtiqa/messaging-protocol';
import type { DataCollection } from '../contracts/content-protocol';
import { accessibleLabel, elementRole, visibleText } from './element-description';
import { refFor } from './element-registry';
import { sanitizedHtml } from './sanitized-html';
import { cssSelector } from './selector';
import { isSensitiveField, redact, safeUrl } from './sensitive-data';

const collectedStyles = [
  'display',
  'position',
  'color',
  'background-color',
  'font-family',
  'font-size',
  'font-weight',
  'line-height',
  'text-align',
  'padding',
  'margin',
  'border',
  'border-radius',
  'width',
  'height',
  'opacity',
];

export function collectElementContext(
  element: Element,
  { elementText, elementHtml, elementCss, sensitiveDataRedaction }: DataCollection,
): ElementContext {
  const clean = (text: string, length: number) =>
    redact(text, sensitiveDataRedaction).slice(0, length);
  const { x, y, width, height } = element.getBoundingClientRect();
  const describable = elementText && !isSensitiveField(element);
  const label = describable && clean(accessibleLabel(element), 300);
  const text = describable && clean(visibleText(element), 1_000);
  const html =
    elementHtml &&
    sanitizedHtml(element, { includeText: elementText, redaction: sensitiveDataRedaction });

  return {
    ref: refFor(element),
    ...identity(element, clean),
    ...(label && { label }),
    ...(text && { text }),
    ...(html && html.length <= 5_000 && { html }),
    selector: clean(cssSelector(element), 1_000),
    ...(element.parentElement && { parent: identity(element.parentElement, clean) }),
    box: {
      x: Math.round(x),
      y: Math.round(y),
      width: Math.round(width),
      height: Math.round(height),
    },
    ...(elementCss && { styles: collectStyles(element) }),
    pageTitle: clean(document.title, 300),
    url: clean(safeUrl(location.href), 2_000),
  };
}

export function summarizeElement(
  element: Element,
  { elementText, sensitiveDataRedaction }: DataCollection,
): ElementSummary {
  const label = redact(accessibleLabel(element), sensitiveDataRedaction).slice(0, 200);
  return {
    ref: refFor(element),
    type: elementRole(element) ?? element.tagName.toLowerCase(),
    ...(elementText && label && { label }),
    disabled: element.matches(':disabled, [aria-disabled="true"]'),
    sensitive: isSensitiveField(element),
  };
}

function identity(element: Element, clean: (text: string, length: number) => string) {
  const role = elementRole(element);
  return {
    tagName: element.tagName.toLowerCase().slice(0, 100),
    ...(element.id && { id: clean(element.id, 200) }),
    classes: [...element.classList].slice(0, 30).map((name) => clean(name, 200)),
    ...(role && { role: role.slice(0, 100) }),
  };
}

function collectStyles(element: Element): Record<string, string> {
  const computed = getComputedStyle(element);
  return Object.fromEntries(
    collectedStyles.map((name) => [name, computed.getPropertyValue(name).slice(0, 500)]),
  );
}
