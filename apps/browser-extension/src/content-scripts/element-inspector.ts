import type { ContentEvent, DataCollection } from '../contracts/content-protocol';
import { collectElementContext } from './element-context';
import { elementRole } from './element-description';
import { InspectionOverlay } from './inspection-overlay';
import { isPageLayer, topmostPageElement } from './page-layer';

const CLICK_SUPPRESSION_MS = 400;
const suppressedEvents = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'click',
  'auxclick',
  'dblclick',
  'contextmenu',
  'touchstart',
  'touchend',
] as const;

export class ElementInspector {
  private overlay?: InspectionOverlay;
  private dataCollection?: DataCollection;
  private hovered?: Element;
  private releaseTimer?: number;

  constructor(private readonly notify: (event: ContentEvent) => void) {}

  start(accentColor: string, dataCollection: DataCollection): void {
    this.stop();
    this.dataCollection = dataCollection;
    this.overlay = new InspectionOverlay(accentColor);
    this.toggleListeners(true);
  }

  stop(): void {
    clearTimeout(this.releaseTimer);
    this.overlay?.remove();
    this.overlay = undefined;
    this.hovered = undefined;
    this.toggleListeners(false);
  }

  private toggleListeners(active: boolean): void {
    const toggle = active ? window.addEventListener : window.removeEventListener;
    toggle.call(window, 'pointermove', this.onMove as EventListener, true);
    toggle.call(window, 'keydown', this.onKeydown as EventListener, true);
    toggle.call(window, 'scroll', this.redraw, true);
    toggle.call(window, 'resize', this.redraw, true);
    for (const type of suppressedEvents) {
      toggle.call(window, type, this.onPointerEvent, { capture: true, passive: false } as never);
    }
  }

  private readonly onMove = (event: PointerEvent): void => {
    if (event.isTrusted && this.overlay) {
      this.hovered = elementAt(event);
      this.redraw();
    }
  };

  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (event.isTrusted && event.key === 'Escape') {
      block(event);
      this.stop();
      this.notify({ type: 'inspectionCancelled' });
    }
  };

  private readonly onPointerEvent = (event: Event): void => {
    if (!event.isTrusted) {
      return;
    }
    block(event);
    if (event.type === 'pointerup' && this.overlay) {
      this.select(elementAt(event as PointerEvent));
    }
  };

  private readonly redraw = (): void => {
    if (this.hovered?.isConnected) {
      this.overlay?.highlight(this.hovered, elementRole(this.hovered));
    }
  };

  private select(element: Element | undefined): void {
    if (!element || !this.dataCollection) {
      return;
    }
    this.overlay?.remove();
    this.overlay = undefined;
    this.releaseTimer = window.setTimeout(() => this.stop(), CLICK_SUPPRESSION_MS);
    this.notify({
      type: 'elementSelected',
      element: collectElementContext(element, this.dataCollection),
    });
  }
}

function elementAt(event: PointerEvent): Element | undefined {
  const [target] = event.composedPath();
  if (target instanceof Element && isPageLayer(target)) {
    return topmostPageElement(event.clientX, event.clientY);
  }
  return target instanceof Element ? target : undefined;
}

function block(event: Event): void {
  event.preventDefault();
  event.stopImmediatePropagation();
}
