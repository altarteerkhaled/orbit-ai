import { elementContextSchema } from '@irtiqa/messaging-protocol';
import { assertFeature, isOriginAllowed } from '@irtiqa/policy-engine';
import { IrtiqaError } from '@irtiqa/shared-types';
import type { ContentEvent } from '../contracts/content-protocol';
import type { ConnectionManager } from './connection-manager';
import { injectContentScript, sendToPage } from './content-client';
import type { Panel } from './panel-hub';
import type { SiteAccess } from './site-access';

interface Inspection {
  panel: Panel;
  tabId: number;
  documentId: string;
}

export class InspectionController {
  private active?: Inspection;
  private readonly selections = new Map<number, Panel>();

  constructor(
    private readonly connection: ConnectionManager,
    private readonly siteAccess: SiteAccess,
  ) {}

  async start(panel: Panel): Promise<void> {
    const { policy } = this.connection;
    assertFeature(policy, 'elementInspector');
    const page = await this.siteAccess.describeActivePage(panel.windowId);
    if (page.access !== 'allowed' || page.tabId === undefined) {
      throw new IrtiqaError(
        page.access === 'permissionRequired' ? 'SITE_ACCESS_REQUIRED' : 'ORIGIN_NOT_ALLOWED',
      );
    }
    this.finish();
    const { tabId } = page;
    const documentId = await injectContentScript(tabId);
    await sendToPage(tabId, documentId, {
      type: 'startInspection',
      accentColor: policy.application.primaryColor,
      dataCollection: policy.dataCollection,
    });
    this.active = { panel, tabId, documentId };
    panel.post({ type: 'inspection', active: true });
  }

  stop(panel: Panel): void {
    if (this.active?.panel === panel) {
      this.finish();
    }
  }

  invalidate(tabId: number): void {
    if (this.active?.tabId === tabId) {
      this.finish();
    }
    this.selections.get(tabId)?.post({ type: 'selectionInvalidated' });
    this.selections.delete(tabId);
  }

  handleContentEvent(event: ContentEvent, sender: chrome.runtime.MessageSender): void {
    const { active } = this;
    if (!active || sender.tab?.id !== active.tabId || sender.documentId !== active.documentId) {
      return;
    }
    this.active = undefined;
    active.panel.post({ type: 'inspection', active: false });
    if (event.type !== 'elementSelected') {
      return;
    }
    const parsed = elementContextSchema.safeParse(event.element);
    if (parsed.success && isOriginAllowed(this.connection.policy, parsed.data.url)) {
      this.selections.set(active.tabId, active.panel);
      active.panel.post({ type: 'elementSelected', element: parsed.data });
    }
  }

  private finish(): void {
    if (!this.active) {
      return;
    }
    const { panel, tabId, documentId } = this.active;
    this.active = undefined;
    panel.post({ type: 'inspection', active: false });
    void sendToPage(tabId, documentId, { type: 'stopInspection' }).catch(() => undefined);
  }
}
