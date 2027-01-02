import type { MessageOf } from '@irtiqa/messaging-protocol';
import { captureResult } from '@irtiqa/shared-types';
import type { ContentCommand, NotePin } from '../contracts/content-protocol';
import type { ConnectionManager } from './connection-manager';
import { injectContentScript, sendToPage } from './content-client';
import type { SiteAccess } from './site-access';
import type { TaskAuthorizations } from './task-authorizations';

const INTRODUCTION_MS = 1_500;

type ActivityUpdate = MessageOf<'ACTIVITY_UPDATE'>;

export class PagePresence {
  private readonly activities = new Map<number, ActivityUpdate>();
  private readonly introductions = new Map<string, Promise<void>>();
  private readonly introduced = new Set<string>();

  constructor(
    private readonly connection: ConnectionManager,
    private readonly siteAccess: SiteAccess,
    private readonly tasks: TaskAuthorizations,
  ) {}

  report(update: ActivityUpdate): void {
    const tabId = this.tasks.findTab(update.taskId);
    if (tabId !== undefined) {
      this.activities.set(tabId, update);
      if (!this.introductions.has(update.taskId)) {
        this.introductions.set(update.taskId, this.introduce(update.taskId, tabId));
      } else if (this.introduced.has(update.taskId)) {
        this.refresh(tabId);
      }
    }
  }

  async waitForIntroduction(taskId: string): Promise<void> {
    await this.introductions.get(taskId);
  }

  refresh(tabId: number): void {
    const activity = this.activities.get(tabId);
    if (activity) {
      const waiting = activity.payload.status === 'awaitingApproval';
      const text = waiting ? 'Waiting for your approval' : activity.payload.summary;
      void this.show(tabId, text, waiting);
    }
  }

  private async introduce(taskId: string, tabId: number): Promise<void> {
    await this.show(tabId, 'is working on this page', false);
    await new Promise((resolve) => setTimeout(resolve, INTRODUCTION_MS));
    if (this.introductions.has(taskId)) {
      this.introduced.add(taskId);
      this.refresh(tabId);
    }
  }

  private show(tabId: number, text: string, waiting: boolean): Promise<void> {
    const { name, primaryColor } = this.connection.policy.application;
    return this.send(tabId, {
      type: 'showActivity',
      activity: { name, accentColor: primaryColor, text, waiting },
    });
  }

  finish(taskId: string): void {
    this.introductions.delete(taskId);
    this.introduced.delete(taskId);
    for (const [tabId, activity] of this.activities) {
      if (activity.taskId === taskId) {
        this.activities.delete(tabId);
        void this.send(tabId, { type: 'hideActivity' });
      }
    }
  }

  finishAll(): void {
    for (const { taskId } of [...this.activities.values()]) {
      this.finish(taskId);
    }
  }

  taskOn(tabId: number | undefined): ActivityUpdate | undefined {
    return tabId === undefined ? undefined : this.activities.get(tabId);
  }

  async showPins(windowId: number | undefined, pins: NotePin[]): Promise<void> {
    const { access, tabId } = await this.siteAccess.describeActivePage(windowId);
    if (access === 'allowed' && tabId !== undefined) {
      const { primaryColor } = this.connection.policy.application;
      await this.send(tabId, { type: 'showPins', pins, accentColor: primaryColor });
    }
  }

  private async send(tabId: number, command: ContentCommand): Promise<void> {
    await captureResult(async () => {
      const documentId = await injectContentScript(tabId);
      await sendToPage(tabId, documentId, command);
    });
  }
}
