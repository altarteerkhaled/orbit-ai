import type {
  BrowserAction,
  BrowserToolInput,
  BrowserToolOutput,
} from '@irtiqa/messaging-protocol';
import { IrtiqaError } from '@irtiqa/shared-types';
import type { DataCollection, ElementTarget } from '../contracts/content-protocol';
import { collectElementContext, summarizeElement } from './element-context';
import { accessibleLabel, elementRole, isVisible, visibleText } from './element-description';
import { elementFor } from './element-registry';
import { topmostPageElement } from './page-layer';
import { isSensitiveField, redact, safeUrl } from './sensitive-data';

const MAX_PAGE_TEXT = 12_000;
const interactiveElements = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'summary',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
  ...['button', 'link', 'menuitem', 'option', 'tab', 'checkbox', 'radio', 'switch'].map(
    (role) => `[role="${role}"]`,
  ),
].join(',');

export function describeTarget(ref: string, dataCollection: DataCollection): ElementTarget {
  const element = elementFor(ref);
  const control = controlOf(element);
  const href = navigationTarget(control);
  const label = isSensitiveField(element) ? '' : accessibleLabel(element).slice(0, 120);
  const type = elementRole(element) ?? element.tagName.toLowerCase();
  const description = label
    ? `${redact(label, dataCollection.sensitiveDataRedaction)} (${type})`
    : type;
  const submitsForm = isSubmitControl(control);

  return {
    description,
    fingerprint: JSON.stringify([element.tagName, label, submitsForm, href]),
    submitsForm,
    ...(href && { href }),
  };
}

export function performAction(
  action: BrowserAction,
  dataCollection: DataCollection,
  expectedFingerprint?: string,
): unknown {
  if ('ref' in action.input && action.input.ref) {
    const { fingerprint } = describeTarget(action.input.ref, dataCollection);
    if (fingerprint !== expectedFingerprint) {
      throw new IrtiqaError('PAGE_CHANGED');
    }
  }
  switch (action.tool) {
    case 'browser_get_page_context':
      return readPage(dataCollection);
    case 'browser_get_elements':
      return findElements(action.input, dataCollection);
    case 'browser_get_element':
      return inspectElement(action.input, dataCollection);
    case 'browser_click':
      return clickElement(action.input);
    case 'browser_type':
      return enterText(action.input);
    case 'browser_scroll':
      return scrollPage(action.input);
    default:
      throw new IrtiqaError('INVALID_MESSAGE');
  }
}

function pageLocation({ sensitiveDataRedaction }: DataCollection) {
  return {
    url: redact(safeUrl(location.href), sensitiveDataRedaction),
    title: redact(document.title, sensitiveDataRedaction),
  };
}

function readPage(
  dataCollection: DataCollection,
): BrowserToolOutput<'browser_get_page_context'> {
  const clean = (text: string) => redact(text, dataCollection.sensitiveDataRedaction);
  const readable = dataCollection.elementText;
  return {
    ...pageLocation(dataCollection),
    headings: readable
      ? [...document.querySelectorAll('h1, h2, h3')]
          .filter(isVisible)
          .slice(0, 50)
          .map((heading) => clean(visibleText(heading)))
      : [],
    text: readable ? clean(document.body.innerText).slice(0, MAX_PAGE_TEXT) : '',
  };
}

function findElements(
  { query, limit }: BrowserToolInput<'browser_get_elements'>,
  dataCollection: DataCollection,
): BrowserToolOutput<'browser_get_elements'> {
  const words = query?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const matchesQuery = (element: Element) => {
    const searchable = [
      accessibleLabel(element),
      elementRole(element),
      element.tagName,
      element.getAttribute('placeholder'),
    ]
      .join(' ')
      .toLowerCase();
    return words.every((word) => searchable.includes(word));
  };
  return {
    ...pageLocation(dataCollection),
    elements: [...document.querySelectorAll(interactiveElements)]
      .filter((element) => isVisible(element) && matchesQuery(element))
      .slice(0, limit)
      .map((element) => summarizeElement(element, dataCollection)),
  };
}

function inspectElement(
  { ref }: BrowserToolInput<'browser_get_element'>,
  dataCollection: DataCollection,
): BrowserToolOutput<'browser_get_element'> {
  const element = elementFor(ref);
  return { visible: isVisible(element), element: collectElementContext(element, dataCollection) };
}

function clickElement({ ref }: BrowserToolInput<'browser_click'>): { clicked: true } {
  const element = elementFor(ref);
  if (element instanceof HTMLInputElement && element.type === 'file') {
    throw new IrtiqaError('SENSITIVE_FIELD');
  }
  assertInteractable(element);
  if (element instanceof HTMLElement) {
    element.focus({ preventScroll: true });
    element.click();
  } else {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }
  return { clicked: true };
}

function enterText({ ref, text }: BrowserToolInput<'browser_type'>): { entered: true } {
  const element = elementFor(ref);
  if (isSensitiveField(element)) {
    throw new IrtiqaError('SENSITIVE_FIELD');
  }
  assertInteractable(element);
  if (element instanceof HTMLSelectElement) {
    selectOption(element, text);
  } else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    replaceValue(element, text);
  } else if (element instanceof HTMLElement && element.isContentEditable) {
    element.textContent = text;
  } else {
    throw new IrtiqaError('ELEMENT_NOT_INTERACTABLE');
  }
  element.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  return { entered: true };
}

function replaceValue(field: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  const isTextField = elementRole(field) === 'text field';
  if (!isTextField || field.readOnly) {
    throw new IrtiqaError('ELEMENT_NOT_INTERACTABLE');
  }
  const prototype =
    field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  field.focus({ preventScroll: true });
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, text);
  if (field.value.replaceAll('\r\n', '\n') !== text.replaceAll('\r\n', '\n')) {
    throw new IrtiqaError('ELEMENT_NOT_INTERACTABLE', 'The field does not accept this value.');
  }
}

function selectOption(field: HTMLSelectElement, label: string): void {
  const option = [...field.options].find(
    ({ text, disabled }) => !disabled && text.trim().toLowerCase() === label.trim().toLowerCase(),
  );
  if (!option) {
    throw new IrtiqaError('ELEMENT_NOT_FOUND', 'The select field has no such option.');
  }
  field.value = option.value;
}

function scrollPage({
  direction,
  ref,
}: BrowserToolInput<'browser_scroll'>): BrowserToolOutput<'browser_scroll'> {
  const page = document.scrollingElement ?? document.documentElement;
  if (ref) {
    elementFor(ref).scrollIntoView({ block: 'center', behavior: 'instant' });
  } else {
    const step = innerHeight * 0.8;
    const top = {
      up: page.scrollTop - step,
      down: page.scrollTop + step,
      top: 0,
      bottom: page.scrollHeight,
    }[direction];
    page.scrollTo({ top, behavior: 'instant' });
  }
  return {
    position: Math.round(page.scrollTop),
    atTop: page.scrollTop <= 1,
    atBottom: page.scrollTop + innerHeight >= page.scrollHeight - 1,
  };
}

function assertInteractable(element: Element): void {
  if (!isVisible(element) || element.matches(':disabled, [aria-disabled="true"]')) {
    throw new IrtiqaError('ELEMENT_NOT_INTERACTABLE');
  }
  element.scrollIntoView({ block: 'center', behavior: 'instant' });
  const { x, y, width, height } = element.getBoundingClientRect();
  const topmost = topmostPageElement(x + width / 2, y + height / 2);
  const reachable =
    topmost && (element.contains(topmost) || topmost.contains(element) || isLabelOf(topmost, element));
  if (!reachable) {
    throw new IrtiqaError('ELEMENT_NOT_INTERACTABLE');
  }
}

function isLabelOf(candidate: Element, element: Element): boolean {
  return candidate.closest('label')?.control === element;
}

function controlOf(element: Element): Element {
  return element.closest('a[href], area[href], button, input, label') ?? element;
}

function isSubmitControl(control: Element): boolean {
  const target = control instanceof HTMLLabelElement ? control.control : control;
  if (target instanceof HTMLButtonElement) {
    return target.type === 'submit' && target.form !== null;
  }
  return target instanceof HTMLInputElement && ['submit', 'image'].includes(target.type);
}

function navigationTarget(control: Element): string | undefined {
  if (!(control instanceof HTMLAnchorElement || control instanceof HTMLAreaElement)) {
    return undefined;
  }
  if (control.protocol === 'javascript:') {
    return undefined;
  }
  const [target] = control.href.split('#');
  const [current] = location.href.split('#');
  return target === current && control.hash ? undefined : control.href;
}
