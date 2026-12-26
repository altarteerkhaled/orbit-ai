const MAX_DEPTH = 6;

export function cssSelector(element: Element): string {
  const segments: string[] = [];
  let current: Element | null = element;
  while (current && segments.length < MAX_DEPTH) {
    segments.unshift(segmentFor(current));
    const selector = segments.join(' > ');
    if (document.querySelectorAll(selector).length === 1) {
      return selector;
    }
    current = current.parentElement;
  }
  return segments.join(' > ');
}

function segmentFor(element: Element): string {
  if (element.id) {
    return `#${CSS.escape(element.id)}`;
  }
  const tag = CSS.escape(element.tagName.toLowerCase());
  const classes = [...element.classList].slice(0, 3).map((name) => `.${CSS.escape(name)}`);
  const base = `${tag}${classes.join('')}`;
  const siblings = [...(element.parentElement?.children ?? [])].filter((sibling) =>
    sibling.matches(base),
  );
  if (siblings.length <= 1) {
    return base;
  }
  return `${base}:nth-child(${[...element.parentElement!.children].indexOf(element) + 1})`;
}
