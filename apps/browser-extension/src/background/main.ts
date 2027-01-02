import { assertAutoModeAllowed, assertProjectAllowed, isOriginAllowed } from '@irtiqa/policy-engine';
import { captureResult, toErrorDetails } from '@irtiqa/shared-types';
import type { ContentEvent } from '../contracts/content-protocol';
import { PREFERENCES_KEY, type PanelCommand } from '../contracts/panel-protocol';
import { BrowserExecutor } from './browser-executor';
import { ConnectionManager } from './connection-manager';
import { InspectionController } from './inspection-controller';
import { PagePresence } from './page-presence';
import { type Panel, PanelHub } from './panel-hub';
import { SiteAccess } from './site-access';
import { TaskAuthorizations } from './task-authorizations';

const panels = new PanelHub(handlePanelCommand, handlePanelClosed);
const tasks = new TaskAuthorizations();
const connection = new ConnectionManager(panels, tasks);
const siteAccess = new SiteAccess(connection);
const presence = new PagePresence(connection, siteAccess, tasks);
const executor = new BrowserExecutor(connection, siteAccess, tasks, presence);
const inspection = new InspectionController(connection, siteAccess);

connection.onBrowserRequest = (request) => executor.handle(request);
connection.onActivity = (update) => presence.report(update);
connection.onTaskEnded = (taskId) => presence.finish(taskId);
connection.onChanged = () => {
  if (connection.snapshot.state !== 'connected') {
    presence.finishAll();
  }
  refreshPages();
};

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

chrome.tabs.onActivated.addListener(({ windowId }) => refreshPages(windowId));
chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.status === 'loading') {
    inspection.invalidate(tabId);
  }
  if (change.status === 'complete') {
    presence.refresh(tabId);
  }
  if (change.status || change.title) {
    refreshPages(tab.windowId);
  }
});
chrome.tabs.onRemoved.addListener((tabId) => inspection.invalidate(tabId));
chrome.permissions.onAdded.addListener(() => refreshPages());
chrome.permissions.onRemoved.addListener(() => refreshPages());

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'managed') {
    connection.reconnect();
  } else if (area === 'local' && changes[PREFERENCES_KEY]) {
    void connection.applyPreferences();
  }
});

chrome.runtime.onMessage.addListener((event: ContentEvent, sender) => {
  switch (event.type) {
    case 'stopRequested':
      stopTaskOn(sender.tab?.id);
      break;
    case 'noteWritten':
      forwardNote(event, sender.tab);
      break;
    default:
      inspection.handleContentEvent(event, sender);
  }
  return false;
});

function handlePanelCommand(panel: Panel, command: PanelCommand): void {
  switch (command.type) {
    case 'open':
      panel.post({ type: 'connection', connection: connection.snapshot });
      connection.ensureConnected();
      refreshPages(command.windowId);
      break;
    case 'reconnect':
      connection.reconnect();
      break;
    case 'startInspection':
      void captureResult(() => inspection.start(panel)).then((result) => {
        if (!result.ok) {
          panel.post({ type: 'inspection', active: false, error: result.error });
        }
      });
      break;
    case 'stopInspection':
      inspection.stop(panel);
      break;
    case 'showPins':
      void presence.showPins(panel.windowId, command.pins);
      break;
    case 'send':
      void forward(panel, command.message);
      break;
  }
}

async function forward(
  panel: Panel,
  message: Extract<PanelCommand, { type: 'send' }>['message'],
): Promise<void> {
  if (message.type === 'APPROVAL_RESPONSE') {
    const page = await siteAccess.describeActivePage(panel.windowId);
    tasks.recordApproval(message, page.tabId);
  }
  if (message.type === 'TASK_CANCEL') {
    tasks.revoke(message.taskId);
  }
  if (message.type !== 'CHAT_REQUEST') {
    connection.send(message);
    return;
  }

  const page = await siteAccess.describeActivePage(panel.windowId);
  const isAllowed = page.access === 'allowed' && page.tabId !== undefined && page.url;
  if (isAllowed) {
    tasks.authorize(message.taskId, page.tabId!);
  }
  try {
    if (message.payload.autoMode) {
      assertAutoModeAllowed(connection.policy);
      tasks.allowAutoMode(message.taskId);
    }
    if (message.payload.projectDirectory) {
      assertProjectAllowed(connection.policy, message.payload.projectDirectory);
    }
    connection.send({
      ...message,
      payload: {
        ...message.payload,
        ...(isAllowed && {
          page: { tabId: page.tabId!, url: page.url!, title: (page.title ?? '').slice(0, 300) },
        }),
      },
    });
  } catch (error) {
    tasks.revoke(message.taskId);
    panel.post({
      type: 'bridge',
      message: {
        type: 'CHAT_RESPONSE_COMPLETE',
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        sessionId: message.sessionId,
        taskId: message.taskId,
        payload: { outcome: 'failed', error: toErrorDetails(error) },
      },
    });
  }
}

function forwardNote(
  { id, text }: Extract<ContentEvent, { type: 'noteWritten' }>,
  tab: chrome.tabs.Tab | undefined,
): void {
  const { policy } = connection.snapshot;
  if (tab?.url && policy?.features.elementInspector && isOriginAllowed(policy, tab.url)) {
    for (const panel of panels.inWindow(tab.windowId)) {
      panel.post({ type: 'noteWritten', id: String(id), text: String(text) });
    }
  }
}

function stopTaskOn(tabId: number | undefined): void {
  const activity = presence.taskOn(tabId);
  if (activity) {
    const { sessionId, taskId } = activity;
    tasks.revoke(taskId);
    connection.send({ type: 'TASK_CANCEL', sessionId, taskId, payload: {} });
  }
}

function handlePanelClosed(panel: Panel): void {
  inspection.stop(panel);
  if (panels.isEmpty) {
    connection.disconnect();
  }
}

function refreshPages(windowId?: number): void {
  for (const panel of panels.inWindow(windowId)) {
    void siteAccess
      .describeActivePage(panel.windowId)
      .then((page) => panel.post({ type: 'page', page }));
  }
}
