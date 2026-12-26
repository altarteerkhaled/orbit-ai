const implicitRoles: Record<string, string> = {
  a: 'link',
  button: 'button',
  form: 'form',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  img: 'image',
  li: 'list item',
  nav: 'navigation',
  ol: 'list',
  select: 'select',
  table: 'table',
  textarea: 'text field',
  ul: 'list',
};

export function elementRole(element: Element): string | undefined {
  const explicit = element.getAttribute('role');
  if (explicit) {
    return explicit;
  }
  if (element instanceof HTMLInputElement) {
    return inputRole(element);
  }
  return implicitRoles[element.tagName.toLowerCase()];
}

export function visibleText(element: Element): string {
  if (element.matches('input, textarea, select, [contenteditable]')) {
    return '';
  }
  const text = element instanceof HTMLElement ? element.innerText : undefined;
  return normalize(text ?? element.textContent ?? '');
}

export function accessibleLabel(element: Element): string {
  const candidates = [
    () => element.getAttribute('aria-label'),
    () => labelledByText(element),
    () => fieldLabel(element),
    () => element.getAttribute('alt'),
    () => buttonValue(element),
    () => visibleText(element).slice(0, 200),
    () => element.getAttribute('placeholder'),
    () => element.getAttribute('title'),
    () => element.getAttribute('name'),
  ];
  for (const candidate of candidates) {
    const label = normalize(candidate() ?? '');
    if (label) {
      return label;
    }
  }
  return '';
}

export function isVisible(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect();
  return (
    width > 0 &&
    height > 0 &&
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  );
}

function inputRole({ type }: HTMLInputElement): string {
  if (['submit', 'button', 'reset', 'image'].includes(type)) {
    return 'button';
  }
  return ['checkbox', 'radio', 'range'].includes(type) ? type : 'text field';
}

function labelledByText(element: Element): string {
  const ids = element.getAttribute('aria-labelledby')?.split(/\s+/) ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
}

function fieldLabel(element: Element): string {
  const labels = (element as HTMLInputElement).labels;
  return labels ? [...labels].map(visibleText).join(' ') : '';
}

function buttonValue(element: Element): string {
  return element instanceof HTMLInputElement && inputRole(element) === 'button'
    ? element.value
    : '';
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
