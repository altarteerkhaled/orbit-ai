import { Injectable, signal } from '@angular/core';
import type { ErrorDetails } from '@irtiqa/shared-types';
import {
  type ConnectionSnapshot,
  PANEL_PORT,
  type PageStatus,
  type PanelCommand,
  type PanelEvent,
} from '../../contracts/panel-protocol';

type PageEvent = Extract<
  PanelEvent,
  { type: 'elementSelected' | 'noteWritten' | 'selectionInvalidated' }
>;
type PageListener = (event: PageEvent) => void;
type BridgeListener = (message: Extract<PanelEvent, { type: 'bridge' }>['message']) => void;

@Injectable({ providedIn: 'root' })
export class ExtensionGateway {
  readonly connection = signal<ConnectionSnapshot>({ state: 'connecting', managedByBrowser: false });
  readonly page = signal<PageStatus>({ access: 'none' });
  readonly inspecting = signal(false);
  readonly inspectionError = signal<ErrorDetails | undefined>(undefined);

  private port = this.open();
  private readonly bridgeListeners: BridgeListener[] = [];
  private readonly pageListeners: PageListener[] = [];

  onBridgeMessage(listener: BridgeListener): void {
    this.bridgeListeners.push(listener);
  }

  onPageEvent(listener: PageListener): void {
    this.pageListeners.push(listener);
  }

  dispatch(command: PanelCommand): void {
    this.port.postMessage(command);
  }

  startInspection(): void {
    this.inspectionError.set(undefined);
    this.dispatch({ type: 'startInspection' });
  }

  private open(): chrome.runtime.Port {
    const port = chrome.runtime.connect({ name: PANEL_PORT });
    port.onMessage.addListener((event: PanelEvent) => this.receive(event));
    port.onDisconnect.addListener(() => {
      this.connection.update((current) => ({ ...current, state: 'disconnected' }));
      this.port = this.open();
    });
    void chrome.windows.getCurrent().then(({ id }) => {
      if (id !== undefined) {
        port.postMessage({ type: 'open', windowId: id } satisfies PanelCommand);
      }
    });
    return port;
  }

  private receive(event: PanelEvent): void {
    switch (event.type) {
      case 'connection':
        this.connection.set(event.connection);
        break;
      case 'page':
        this.page.set(event.page);
        break;
      case 'inspection':
        this.inspecting.set(event.active);
        this.inspectionError.set(event.error);
        break;
      case 'elementSelected':
      case 'noteWritten':
      case 'selectionInvalidated':
        for (const listener of this.pageListeners) {
          listener(event);
        }
        break;
      case 'bridge':
        for (const listener of this.bridgeListeners) {
          listener(event.message);
        }
    }
  }
}
