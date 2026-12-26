const layerHosts = new WeakSet<Element>();

export class PageLayer {
  readonly root: ShadowRoot;
  private readonly host = document.createElement('div');

  constructor(css: string, accentColor: string) {
    this.host.style.cssText =
      'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
    this.host.style.setProperty('--accent', accentColor);
    this.root = this.host.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    this.root.adoptedStyleSheets = [sheet];
    layerHosts.add(this.host);
    document.documentElement.append(this.host);
  }

  remove(): void {
    this.host.remove();
  }
}

export function isPageLayer(element: Element): boolean {
  return layerHosts.has(element);
}

export function topmostPageElement(x: number, y: number): Element | undefined {
  return document.elementsFromPoint(x, y).find((element) => !isPageLayer(element));
}
