import { MAX_NOTE_LENGTH } from '@irtiqa/messaging-protocol';
import type { NotePin } from '../contracts/content-protocol';
import { elementFor } from './element-registry';
import { NoteEditor } from './note-editor';
import { PageLayer } from './page-layer';

const FOLLOW_INTERVAL_MS = 500;
const PIN_HEIGHT = 28;
const EDITOR_SIZE = { width: 270, height: 150 };
const css = `
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  .outline {
    position: fixed;
    border: 2px solid var(--accent);
    border-radius: 6px;
  }
  .pin {
    position: fixed;
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 240px;
    height: ${PIN_HEIGHT}px;
    padding: 0 10px 0 5px;
    border: 0;
    border-radius: 14px 14px 14px 3px;
    background: var(--accent);
    box-shadow: 0 2px 8px rgb(0 0 0 / 28%);
    color: #fff;
    font: 600 12px/18px system-ui, sans-serif;
    cursor: pointer;
    pointer-events: auto;
  }
  .pin:hover { filter: brightness(0.9); }
  .pin:focus-visible { outline: 2px solid #1f2937; outline-offset: 2px; }
  .number {
    flex: none;
    width: 18px;
    border-radius: 50%;
    background: #fff;
    color: var(--accent);
    font-weight: 700;
    text-align: center;
  }
  .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .editor {
    position: fixed;
    width: ${EDITOR_SIZE.width}px;
    padding: 10px;
    border: 1px solid #e5e7eb;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 8px 26px rgb(0 0 0 / 24%);
    pointer-events: auto;
  }
  .editor textarea {
    display: block;
    width: 100%;
    height: 76px;
    padding: 7px 9px;
    border: 1px solid #e5e7eb;
    border-radius: 6px;
    background: #fff;
    color: #1f2937;
    font: 13px/19px system-ui, sans-serif;
    resize: none;
  }
  .editor textarea:focus { border-color: var(--accent); outline: 0; }
  .editor footer { display: flex; justify-content: flex-end; gap: 6px; margin-top: 8px; }
  .editor button {
    height: 28px;
    padding: 0 12px;
    border: 1px solid #e5e7eb;
    border-radius: 6px;
    background: #fff;
    color: #1f2937;
    font: 600 12px system-ui, sans-serif;
    cursor: pointer;
  }
  .editor .save { border-color: var(--accent); background: var(--accent); color: #fff; }
`;

interface PlacedPin {
  pin: NotePin;
  button: HTMLButtonElement;
  outline: HTMLElement;
  element?: Element;
}

export class NotePins {
  private layer?: PageLayer;
  private placed: PlacedPin[] = [];
  private editor?: { id: string; view: NoteEditor };
  private timer?: number;

  constructor(private readonly onWritten: (id: string, text: string) => void) {}

  show(pins: NotePin[], accentColor: string): void {
    if (pins.length === 0) {
      this.clear();
      return;
    }
    const layer = (this.layer ??= this.open(accentColor));
    for (const { button, outline } of this.placed) {
      button.remove();
      outline.remove();
    }
    this.placed = pins.map((pin) => this.place(pin, layer));
    if (!pins.some(({ id }) => id === this.editor?.id)) {
      this.closeEditor();
    }
    this.follow();
  }

  private open(accentColor: string): PageLayer {
    window.addEventListener('scroll', this.follow, true);
    window.addEventListener('resize', this.follow, true);
    this.timer = window.setInterval(this.follow, FOLLOW_INTERVAL_MS);
    return new PageLayer(css, accentColor);
  }

  private clear(): void {
    window.removeEventListener('scroll', this.follow, true);
    window.removeEventListener('resize', this.follow, true);
    clearInterval(this.timer);
    this.closeEditor();
    this.layer?.remove();
    this.layer = undefined;
    this.placed = [];
  }

  private place(pin: NotePin, { root }: PageLayer): PlacedPin {
    const outline = document.createElement('div');
    outline.className = 'outline';
    const button = document.createElement('button');
    button.className = 'pin';
    button.title = pin.text ? 'Edit note' : 'Add note';
    button.append(labelled('number', `${pin.number}`), labelled('text', pin.text ?? '✎ Add note'));
    button.addEventListener('click', (event) => {
      if (event.isTrusted) {
        this.edit(pin);
      }
    });
    root.append(outline, button);
    return { pin, button, outline };
  }

  private edit({ id, text = '' }: NotePin): void {
    this.closeEditor();
    const view = new NoteEditor(text, MAX_NOTE_LENGTH, {
      save: (note) => {
        this.closeEditor();
        this.onWritten(id, note);
      },
      cancel: () => this.closeEditor(),
    });
    this.editor = { id, view };
    this.layer?.root.append(view.element);
    this.follow();
    view.focus();
  }

  private closeEditor(): void {
    this.editor?.view.element.remove();
    this.editor = undefined;
  }

  private readonly follow = (): void => {
    for (const placed of this.placed) {
      if (!placed.element?.isConnected) {
        placed.element = find(placed.pin);
      }
      const box = placed.element?.getBoundingClientRect();
      const visible = box !== undefined && box.width > 0 && box.height > 0;
      placed.button.hidden = !visible;
      placed.outline.hidden = !visible;
      if (visible) {
        this.position(placed, box);
      }
    }
  };

  private position({ pin, button, outline }: PlacedPin, box: DOMRect): void {
    const top = box.top >= PIN_HEIGHT + 4 ? box.top - PIN_HEIGHT - 4 : box.bottom + 4;
    const left = Math.max(4, box.left);
    moveTo(button, left, top);
    moveTo(outline, box.left - 3, box.top - 3);
    Object.assign(outline.style, { width: `${box.width + 6}px`, height: `${box.height + 6}px` });
    if (this.editor?.id === pin.id) {
      const below = Math.max(top + PIN_HEIGHT, box.bottom) + 6;
      moveTo(
        this.editor.view.element,
        Math.min(left, innerWidth - EDITOR_SIZE.width - 8),
        Math.max(8, Math.min(below, innerHeight - EDITOR_SIZE.height)),
      );
    }
  }
}

function find({ ref, selector }: NotePin): Element | undefined {
  try {
    const element = elementFor(ref);
    if (element.matches(selector)) {
      return element;
    }
  } catch {
    return query(selector);
  }
  return query(selector);
}

function query(selector: string): Element | undefined {
  try {
    return document.querySelector(selector) ?? undefined;
  } catch {
    return undefined;
  }
}

function moveTo(element: HTMLElement, left: number, top: number): void {
  Object.assign(element.style, { left: `${left}px`, top: `${top}px` });
}

function labelled(className: string, text: string): HTMLElement {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}
