import { PageLayer } from './page-layer';

const css = `
  .frame {
    position: fixed;
    box-sizing: border-box;
    border: 2px solid var(--accent);
    border-radius: 4px;
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
  .label {
    position: fixed;
    padding: 3px 8px;
    border-radius: 4px;
    background: var(--accent);
    color: #fff;
    font: 600 12px/16px system-ui, sans-serif;
    white-space: nowrap;
  }
  [hidden] { display: none; }
`;

export class InspectionOverlay {
  private readonly layer: PageLayer;
  private readonly frame = document.createElement('div');
  private readonly label = document.createElement('div');

  constructor(accentColor: string) {
    this.frame.className = 'frame';
    this.label.className = 'label';
    this.frame.hidden = true;
    this.label.hidden = true;
    this.layer = new PageLayer(css, accentColor);
    this.layer.root.append(this.frame, this.label);
  }

  highlight(element: Element, role: string | undefined): void {
    const { top, left, width, height } = element.getBoundingClientRect();
    const tag = element.tagName.toLowerCase();
    this.frame.hidden = false;
    Object.assign(this.frame.style, {
      top: `${top}px`,
      left: `${left}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
    this.label.hidden = false;
    this.label.textContent = role && role !== tag ? `${role} · ${tag}` : tag;
    Object.assign(this.label.style, {
      top: `${top >= 28 ? top - 26 : Math.min(top + height + 4, innerHeight - 26)}px`,
      left: `${Math.max(4, left)}px`,
    });
  }

  remove(): void {
    this.layer.remove();
  }
}
