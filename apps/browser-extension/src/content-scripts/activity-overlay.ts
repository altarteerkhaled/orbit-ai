import type { PageActivity } from '../contracts/content-protocol';
import { PageLayer } from './page-layer';

const CURSOR_TRAVEL_MS = 450;
const RIPPLE_MS = 500;
const css = `
  * { box-sizing: border-box; }
  .glow {
    position: fixed;
    inset: 0;
    border: 3px solid var(--accent);
    box-shadow: inset 0 0 26px color-mix(in srgb, var(--accent) 45%, transparent);
    animation: breathe 2.4s ease-in-out infinite;
  }
  .status {
    position: fixed;
    top: 16px;
    left: 50%;
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: min(560px, calc(100vw - 32px));
    padding: 7px 8px 7px 14px;
    border-radius: 10px;
    background: var(--accent);
    box-shadow: 0 6px 22px color-mix(in srgb, var(--accent) 45%, transparent);
    color: #fff;
    font: 14px/20px system-ui, sans-serif;
    translate: -50% 0;
    animation: arrive 350ms ease-out;
  }
  .pulse {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #fff;
    animation: breathe 1.2s ease-in-out infinite;
  }
  .waiting .pulse { background: #fbbf24; }
  strong { flex: none; font-weight: 650; }
  .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  button {
    flex: none;
    height: 28px;
    margin-left: 4px;
    padding: 0 12px;
    border: 0;
    border-radius: 6px;
    background: #fff;
    color: var(--accent);
    font: 700 12px system-ui, sans-serif;
    cursor: pointer;
    pointer-events: auto;
  }
  .target {
    position: fixed;
    border: 2px solid var(--accent);
    border-radius: 6px;
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    transition: all ${CURSOR_TRAVEL_MS}ms ease;
  }
  .cursor {
    position: fixed;
    top: 0;
    left: 0;
    display: flex;
    align-items: flex-start;
    filter: drop-shadow(0 2px 4px rgb(0 0 0 / 35%));
    transition: transform ${CURSOR_TRAVEL_MS}ms cubic-bezier(0.3, 0.7, 0.2, 1);
  }
  .cursor span {
    margin: 16px 0 0 -4px;
    padding: 2px 8px;
    border-radius: 6px;
    background: var(--accent);
    color: #fff;
    font: 600 11px/16px system-ui, sans-serif;
    white-space: nowrap;
  }
  .ripple {
    position: fixed;
    width: 44px;
    height: 44px;
    margin: -22px 0 0 -22px;
    border: 3px solid var(--accent);
    border-radius: 50%;
    animation: ripple ${RIPPLE_MS}ms ease-out forwards;
  }
  [hidden] { display: none; }
  @keyframes arrive { from { opacity: 0; translate: -50% -24px; } }
  @keyframes breathe { 50% { opacity: 0.5; } }
  @keyframes ripple { from { opacity: 1; scale: 0.2; } to { opacity: 0; scale: 1.2; } }
  @media (prefers-reduced-motion: reduce) {
    * { animation: none !important; transition: none !important; }
  }
`;

interface View {
  layer: PageLayer;
  status: HTMLElement;
  name: HTMLElement;
  text: HTMLElement;
  target: HTMLElement;
  cursor: HTMLElement;
  cursorName: HTMLElement;
}

export class ActivityOverlay {
  private view?: View;
  private pointed?: Element;
  private arrival?: Promise<void>;

  constructor(private readonly onStop: () => void) {}

  show({ name, accentColor, text, waiting }: PageActivity): void {
    this.view ??= this.open(accentColor);
    const { view } = this;
    view.name.textContent = name;
    view.cursorName.textContent = name;
    view.text.textContent = text;
    view.status.classList.toggle('waiting', waiting);
  }

  hide(): void {
    window.removeEventListener('scroll', this.follow, true);
    window.removeEventListener('resize', this.follow, true);
    this.view?.layer.remove();
    this.view = undefined;
    this.pointed = undefined;
  }

  async moveTo(element: Element): Promise<void> {
    if (!this.view) {
      return;
    }
    if (!isInViewport(element)) {
      element.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    if (this.pointed !== element) {
      this.pointed = element;
      this.arrival = cursorTravel();
    }
    this.follow();
    await this.arrival;
  }

  press(element: Element): void {
    if (!this.view) {
      return;
    }
    const { x, y } = centerOf(element);
    const ripple = create('div', 'ripple');
    Object.assign(ripple.style, { left: `${x}px`, top: `${y}px` });
    this.view.layer.root.append(ripple);
    setTimeout(() => ripple.remove(), RIPPLE_MS);
  }

  private readonly follow = (): void => {
    if (!this.view || !this.pointed) {
      return;
    }
    const { target, cursor } = this.view;
    const visible = this.pointed.isConnected;
    target.hidden = !visible;
    cursor.hidden = !visible;
    if (visible) {
      const { left, top, width, height } = this.pointed.getBoundingClientRect();
      const { x, y } = centerOf(this.pointed);
      Object.assign(target.style, {
        left: `${left - 4}px`,
        top: `${top - 4}px`,
        width: `${width + 8}px`,
        height: `${height + 8}px`,
      });
      cursor.style.transform = `translate(${x}px, ${y}px)`;
    }
  };

  private open(accentColor: string): View {
    const layer = new PageLayer(css, accentColor);
    const status = create('div', 'status');
    const name = create('strong');
    const text = create('span', 'text');
    const stop = create('button');
    stop.textContent = 'Stop';
    stop.addEventListener('click', (event) => {
      if (event.isTrusted) {
        this.onStop();
      }
    });
    status.append(create('span', 'pulse'), name, text, stop);

    const target = create('div', 'target');
    const cursor = create('div', 'cursor');
    const cursorName = create('span');
    cursor.append(cursorIcon(), cursorName);
    cursor.style.transform = `translate(${innerWidth / 2}px, ${innerHeight / 2}px)`;
    target.hidden = true;
    layer.root.append(create('div', 'glow'), target, cursor, status);
    window.addEventListener('scroll', this.follow, true);
    window.addEventListener('resize', this.follow, true);
    return { layer, status, name, text, target, cursor, cursorName };
  }
}

function cursorTravel(): Promise<void> {
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : CURSOR_TRAVEL_MS;
  return new Promise((resolve) => setTimeout(resolve, duration));
}

function create(tag: string, className = ''): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}

function cursorIcon(): SVGSVGElement {
  const namespace = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(namespace, 'svg');
  const path = document.createElementNS(namespace, 'path');
  icon.setAttribute('width', '26');
  icon.setAttribute('height', '26');
  icon.setAttribute('viewBox', '0 0 24 24');
  path.setAttribute('d', 'M2 2l7.5 19 2.8-8.2L20.5 10z');
  path.setAttribute('fill', 'var(--accent)');
  path.setAttribute('stroke', '#fff');
  path.setAttribute('stroke-width', '1.8');
  path.setAttribute('stroke-linejoin', 'round');
  icon.append(path);
  return icon;
}

function centerOf(element: Element): { x: number; y: number } {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

function isInViewport(element: Element): boolean {
  const { top, bottom } = element.getBoundingClientRect();
  return top >= 0 && bottom <= innerHeight;
}
