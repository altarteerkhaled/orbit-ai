import type { ExtensionMessageDraft, MessageOf } from '@irtiqa/messaging-protocol';
import { IrtiqaError } from '@irtiqa/shared-types';

type ApprovalResponse = Extract<ExtensionMessageDraft, { type: 'APPROVAL_RESPONSE' }>;

interface PendingApproval {
  taskId: string;
  sessionId: string;
  expiresAt: number;
  authorizesTask: boolean;
}

export class TaskAuthorizations {
  private readonly tabs = new Map<string, number>();
  private readonly automatic = new Set<string>();
  private readonly pending = new Map<string, PendingApproval>();
  private readonly approved = new Map<string, PendingApproval>();

  authorize(taskId: string, tabId: number): void {
    this.tabs.set(taskId, tabId);
  }

  allowAutoMode(taskId: string): void {
    this.automatic.add(taskId);
  }

  stopAutoMode(taskId: string): void {
    this.automatic.delete(taskId);
  }

  isAutomatic(taskId: string): boolean {
    return this.automatic.has(taskId);
  }

  findTab(taskId: string): number | undefined {
    return this.tabs.get(taskId);
  }

  tabFor(taskId: string): number {
    const tabId = this.findTab(taskId);
    if (tabId === undefined) {
      throw new IrtiqaError('TASK_NOT_AUTHORIZED', 'No approved page was open when this task started.');
    }
    return tabId;
  }

  expectApproval({
    taskId,
    sessionId,
    requestId,
    payload,
  }: Pick<
    MessageOf<'APPROVAL_REQUIRED'>,
    'taskId' | 'sessionId' | 'requestId' | 'payload'
  >): void {
    this.pending.set(requestId, {
      taskId,
      sessionId,
      expiresAt: payload.expiresAt,
      authorizesTask: payload.kind === 'terminalSession',
    });
  }

  recordApproval(response: ApprovalResponse, activeTabId: number | undefined): void {
    const approval = this.pending.get(response.requestId);
    this.pending.delete(response.requestId);
    const matches =
      approval?.taskId === response.taskId &&
      approval.sessionId === response.sessionId &&
      approval.expiresAt > Date.now();
    if (!approval || !matches || !response.payload.approved) {
      return;
    }
    if (approval.authorizesTask && activeTabId !== undefined) {
      this.authorize(approval.taskId, activeTabId);
    } else {
      this.approved.set(response.requestId, approval);
    }
  }

  consumeApproval(taskId: string, requestId: string): void {
    const approval = this.approved.get(requestId);
    this.approved.delete(requestId);
    if (approval?.taskId !== taskId) {
      throw new IrtiqaError('APPROVAL_REQUIRED');
    }
    if (approval.expiresAt <= Date.now()) {
      throw new IrtiqaError('APPROVAL_EXPIRED');
    }
  }

  revoke(taskId: string): void {
    this.tabs.delete(taskId);
    this.automatic.delete(taskId);
    for (const approvals of [this.pending, this.approved]) {
      for (const [requestId, approval] of approvals) {
        if (approval.taskId === taskId) {
          approvals.delete(requestId);
        }
      }
    }
  }

  revokeAll(): void {
    this.tabs.clear();
    this.automatic.clear();
    this.pending.clear();
    this.approved.clear();
  }
}
