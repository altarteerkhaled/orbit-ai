import { PANEL_PORT, type PanelCommand, type PanelEvent } from '../contracts/panel-protocol';

export class Panel {
  windowId?: number;
  private open = true;

  constructor(private readonly port: chrome.runtime.Port) {
    port.onDisconnect.addListener(() => {
      this.open = false;
    });
  }

  post(event: PanelEvent): void {
    if (this.open) {
      this.port.postMessage(event);
    }
  }
}

export class PanelHub {
  private readonly panels = new Set<Panel>();

  constructor(
    onCommand: (panel: Panel, command: PanelCommand) => void,
    onClosed: (panel: Panel) => void,
  ) {
    chrome.runtime.onConnect.addListener((port) => {
      if (port.name !== PANEL_PORT || port.sender?.tab || port.sender?.id !== chrome.runtime.id) {
        port.disconnect();
        return;
      }
      const panel = new Panel(port);
      this.panels.add(panel);
      port.onMessage.addListener((command: PanelCommand) => {
        if (command.type === 'open') {
          panel.windowId = command.windowId;
        }
        onCommand(panel, command);
      });
      port.onDisconnect.addListener(() => {
        this.panels.delete(panel);
        onClosed(panel);
      });
    });
  }

  get isEmpty(): boolean {
    return this.panels.size === 0;
  }

  inWindow(windowId?: number): Panel[] {
    return [...this.panels].filter(
      (panel) => windowId === undefined || panel.windowId === windowId,
    );
  }

  broadcast(event: PanelEvent): void {
    for (const panel of this.panels) {
      panel.post(event);
    }
  }
}
