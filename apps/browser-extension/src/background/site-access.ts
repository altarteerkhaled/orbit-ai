import { assertOriginAllowed, isOriginAllowed } from '@irtiqa/policy-engine';
import { IrtiqaError } from '@irtiqa/shared-types';
import { toMatchPattern } from '../contracts/match-pattern';
import type { PageStatus } from '../contracts/panel-protocol';
import type { ConnectionManager } from './connection-manager';

export type AccessibleTab = chrome.tabs.Tab & { id: number; url: string };

export class SiteAccess {
  constructor(private readonly connection: ConnectionManager) {}

  async describeActivePage(windowId?: number): Promise<PageStatus> {
    const { state, policy } = this.connection.snapshot;
    const [tab] = await chrome.tabs.query({
      active: true,
      ...(windowId === undefined ? { lastFocusedWindow: true } : { windowId }),
    });
    if (state !== 'connected' || !policy || tab?.id === undefined) {
      return { access: 'none' };
    }
    if (!tab.url) {
      const origins = policy.browser.allowedOrigins.map(toMatchPattern);
      const granted = origins.length === 0 || (await chrome.permissions.contains({ origins }));
      return { access: granted ? 'blocked' : 'permissionRequired' };
    }
    if (!isOriginAllowed(policy, tab.url)) {
      return { access: 'blocked' };
    }
    const page = { tabId: tab.id, url: tab.url, title: tab.title ?? '' };
    const granted = await chrome.permissions.contains({ origins: [toMatchPattern(tab.url)] });
    return { access: granted ? 'allowed' : 'permissionRequired', ...page };
  }

  async requireTab(tabId: number): Promise<AccessibleTab> {
    const { policy } = this.connection;
    const tab = await chrome.tabs.get(tabId).catch(() => {
      throw new IrtiqaError('TAB_CLOSED');
    });
    if (policy.browser.activeTabOnly && !tab.active) {
      throw new IrtiqaError('TAB_NOT_ACTIVE');
    }
    if (!tab.url) {
      throw new IrtiqaError('ORIGIN_NOT_ALLOWED');
    }
    assertOriginAllowed(policy, tab.url);
    if (!(await chrome.permissions.contains({ origins: [toMatchPattern(tab.url)] }))) {
      throw new IrtiqaError('SITE_ACCESS_REQUIRED');
    }
    return { ...tab, id: tabId, url: tab.url };
  }
}
