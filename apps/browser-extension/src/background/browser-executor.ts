import type { BrowserAction, PageTarget } from '@irtiqa/messaging-protocol';
import { assertOriginAllowed, assertToolEnabled, authorizeBrowserAction } from '@irtiqa/policy-engine';
import { captureResult, IrtiqaError } from '@irtiqa/shared-types';
import type { ElementTarget } from '../contracts/content-protocol';
import type { BrowserRequest, ConnectionManager } from './connection-manager';
import { injectContentScript, sendToPage } from './content-client';
import { waitForNavigation, waitForPossibleNavigation } from './navigation';
import type { PagePresence } from './page-presence';
import type { AccessibleTab, SiteAccess } from './site-access';
import type { TaskAuthorizations } from './task-authorizations';

export class BrowserExecutor {
  constructor(
    private readonly connection: ConnectionManager,
    private readonly siteAccess: SiteAccess,
    private readonly tasks: TaskAuthorizations,
    private readonly presence: PagePresence,
  ) {}

  async handle(request: BrowserRequest): Promise<void> {
    const { sessionId, taskId, requestId } = request;
    const context = { sessionId, taskId, requestId };
    if (request.type === 'BROWSER_TARGET_REQUEST') {
      await this.presence.waitForIntroduction(taskId);
      const payload = await captureResult(() => this.resolve(taskId, request.payload.action));
      this.connection.send({ type: 'BROWSER_TARGET_RESULT', ...context, payload });
    } else {
      const payload = await captureResult(() => this.perform(request));
      this.connection.send({ type: 'BROWSER_ACTION_RESULT', ...context, payload });
    }
  }

  private async resolve(taskId: string, action: BrowserAction): Promise<PageTarget> {
    const { policy } = this.connection;
    assertToolEnabled(policy, action.tool);
    const tab = await this.siteAccess.requireTab(this.tasks.tabFor(taskId));
    const documentId = await injectContentScript(tab.id);
    const ref = 'ref' in action.input ? action.input.ref : undefined;
    const element =
      ref !== undefined
        ? await sendToPage<ElementTarget>(tab.id, documentId, {
            type: 'describeElement',
            ref,
            dataCollection: policy.dataCollection,
          })
        : undefined;
    return {
      tabId: tab.id,
      documentId,
      url: tab.url,
      title: tab.title ?? '',
      ...(element && { element }),
    };
  }

  private async perform({
    taskId,
    requestId,
    payload: { action, target },
  }: Extract<BrowserRequest, { type: 'BROWSER_ACTION_REQUEST' }>): Promise<unknown> {
    const current = await this.resolve(taskId, action);
    if (!isSameTarget(current, target)) {
      throw new IrtiqaError('PAGE_CHANGED');
    }
    const { requiresApproval } = authorizeBrowserAction(this.connection.policy, action, current, {
      autoMode: this.tasks.isAutomatic(taskId),
    });
    if (requiresApproval) {
      this.tasks.consumeApproval(taskId, requestId);
    }
    const tab = await this.siteAccess.requireTab(this.tasks.tabFor(taskId));
    return this.run(tab, current, action);
  }

  private async run(tab: AccessibleTab, target: PageTarget, action: BrowserAction): Promise<unknown> {
    if (action.tool === 'browser_click' || action.tool === 'browser_type') {
      const { ref } = action.input;
      await sendToPage(tab.id, target.documentId, { type: 'moveCursor', ref });
    }
    switch (action.tool) {
      case 'browser_get_active_tab':
        return { tabId: tab.id, ...describeLocation(tab) };
      case 'browser_navigate': {
        const settled = waitForNavigation(tab.id);
        await chrome.tabs.update(tab.id, { url: action.input.url });
        await settled;
        return this.landedPage(tab.id);
      }
      case 'browser_click': {
        const settled = waitForPossibleNavigation(tab.id);
        await this.performInPage(target, action);
        await settled;
        return { clicked: true, ...(await this.landedPage(tab.id)) };
      }
      default:
        return this.performInPage(target, action);
    }
  }

  private performInPage(target: PageTarget, action: BrowserAction): Promise<unknown> {
    return sendToPage(target.tabId, target.documentId, {
      type: 'performAction',
      action,
      expectedFingerprint: target.element?.fingerprint,
      dataCollection: this.connection.policy.dataCollection,
    });
  }

  private async landedPage(tabId: number): Promise<{ url: string; title: string }> {
    const tab = await chrome.tabs.get(tabId).catch(() => {
      throw new IrtiqaError('TAB_CLOSED');
    });
    if (!tab.url) {
      throw new IrtiqaError('ORIGIN_NOT_ALLOWED', 'The page moved to a website that is not approved.');
    }
    assertOriginAllowed(this.connection.policy, tab.url);
    return describeLocation({ url: tab.url, title: tab.title });
  }
}

function describeLocation({ url, title }: { url: string; title?: string }) {
  const { origin, pathname } = new URL(url);
  return { url: `${origin}${pathname}`, title: title ?? '' };
}

function isSameTarget(current: PageTarget, approved: PageTarget): boolean {
  return (
    current.tabId === approved.tabId &&
    current.documentId === approved.documentId &&
    current.url === approved.url &&
    current.element?.fingerprint === approved.element?.fingerprint
  );
}
