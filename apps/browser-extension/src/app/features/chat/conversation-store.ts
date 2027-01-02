import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import type {
  BridgeMessage,
  ElementNote,
  MessageOf,
  Project,
} from '@irtiqa/messaging-protocol';
import { IrtiqaError, toErrorDetails } from '@irtiqa/shared-types';
import { ExtensionGateway } from '../../core/extension-gateway';
import { ProjectStore } from '../projects/project-store';
import { ConversationHistory, type SavedConversation } from './conversation-history';
import type { ApprovalState, ConversationItem, ItemOf } from './conversation-items';

@Injectable({ providedIn: 'root' })
export class ConversationStore {
  private readonly gateway = inject(ExtensionGateway);
  private readonly projects = inject(ProjectStore);
  private readonly history = inject(ConversationHistory);
  private readonly boundProject = signal<Project | undefined>(undefined);
  private readonly entries = signal<ConversationItem[]>([]);
  private readonly activeTask = signal<string | undefined>(undefined);
  private sessionId = crypto.randomUUID();
  private established = false;

  readonly autoMode = signal(false);
  readonly autoModeAllowed = computed(
    () => this.gateway.connection().policy?.claude.allowAutoMode === true,
  );
  readonly items = this.entries.asReadonly();
  readonly started = computed(() => this.entries().length > 0);
  readonly project = computed(() => {
    const bound = this.boundProject();
    return this.started()
      ? bound && (this.projects.find(bound.directory) ?? bound)
      : this.projects.preferred();
  });
  readonly running = computed(() => this.activeTask() !== undefined);
  readonly awaitingApproval = computed(() =>
    this.entries().some((item) => item.kind === 'approval' && item.state === 'pending'),
  );
  readonly canSend = computed(() => {
    const { state, policy } = this.gateway.connection();
    return state === 'connected' && policy?.features.chat === true && !this.running();
  });

  constructor() {
    this.gateway.onBridgeMessage((message) => this.receive(message));
    effect(() => {
      const { state } = this.gateway.connection();
      if (state !== 'connected' && state !== 'connecting') {
        untracked(() => this.handleConnectionLoss());
      }
    });
  }

  send(text: string, notes: ElementNote[] = []): void {
    const taskId = crypto.randomUUID();
    const project = this.project();
    const attachments = notes.length ? { notes } : {};
    this.boundProject.set(project);
    this.projects.refresh();
    this.append({ kind: 'user', id: taskId, text, ...attachments });
    this.activeTask.set(taskId);
    this.gateway.dispatch({
      type: 'send',
      message: {
        type: 'CHAT_REQUEST',
        sessionId: this.sessionId,
        taskId,
        payload: {
          text,
          continues: this.established,
          ...(this.autoMode() && this.autoModeAllowed() && { autoMode: true }),
          ...attachments,
          ...(project && { projectDirectory: project.directory }),
        },
      },
    });
  }

  stop(): void {
    const taskId = this.activeTask();
    if (taskId) {
      this.gateway.dispatch({
        type: 'send',
        message: { type: 'TASK_CANCEL', sessionId: this.sessionId, taskId, payload: {} },
      });
    }
  }

  answer({ approval }: ItemOf<'approval'>, approved: boolean): void {
    const { sessionId, taskId, requestId } = approval;
    this.settleApproval(requestId, approved ? 'approved' : 'rejected');
    this.gateway.dispatch({
      type: 'send',
      message: { type: 'APPROVAL_RESPONSE', sessionId, taskId, requestId, payload: { approved } },
    });
  }

  expire(requestId: string): void {
    this.settleApproval(requestId, 'expired');
  }

  startNew(): void {
    this.leave();
    this.projects.refresh();
    this.sessionId = crypto.randomUUID();
    this.established = false;
    this.boundProject.set(undefined);
    this.entries.set([]);
  }

  open({ sessionId, items, project }: SavedConversation): void {
    this.leave();
    this.sessionId = sessionId as typeof this.sessionId;
    this.established = items.some(({ kind }) => kind === 'assistant');
    this.boundProject.set(project);
    this.entries.set(items);
  }

  private leave(): void {
    if (this.running()) {
      this.save();
    }
    this.gateway.dispatch({
      type: 'send',
      message: { type: 'SESSION_END', sessionId: this.sessionId, payload: {} },
    });
    this.activeTask.set(undefined);
    this.autoMode.set(false);
  }

  private save(): void {
    this.history.save(this.sessionId, this.entries(), this.boundProject());
  }

  private receive(message: BridgeMessage): void {
    if (message.type === 'ERROR') {
      this.append({ kind: 'error', id: message.id, error: message.payload });
      return;
    }
    if (!('sessionId' in message) || !this.isRelevant(message.sessionId)) {
      return;
    }
    switch (message.type) {
      case 'CHAT_RESPONSE_CHUNK':
        this.appendText(message);
        break;
      case 'CHAT_RESPONSE_COMPLETE':
        this.completeTask(message);
        break;
      case 'ACTIVITY_UPDATE':
        this.upsert({
          kind: 'activity',
          id: message.requestId,
          taskId: message.taskId,
          activity: message.payload,
        });
        break;
      case 'APPROVAL_REQUIRED':
        this.append({
          kind: 'approval',
          id: `approval-${message.requestId}`,
          approval: message,
          state: 'pending',
        });
        break;
      case 'SECURITY_WARNING':
        this.append({ kind: 'warning', id: message.id, excerpt: message.payload.excerpt });
        break;
      case 'TASK_CANCEL':
        this.expireApprovals(message.taskId);
        break;
    }
  }

  private isRelevant(sessionId: string | undefined): boolean {
    return sessionId === this.sessionId || sessionId?.startsWith('terminal-') === true;
  }

  private appendText({ id, payload }: MessageOf<'CHAT_RESPONSE_CHUNK'>): void {
    this.established = true;
    const last = this.entries().at(-1);
    if (last?.kind === 'assistant') {
      this.upsert({ ...last, text: last.text + payload.text });
    } else if (payload.text.trim()) {
      this.append({ kind: 'assistant', id, text: payload.text });
    }
  }

  private completeTask({ id, taskId, payload }: MessageOf<'CHAT_RESPONSE_COMPLETE'>): void {
    if (taskId !== this.activeTask()) {
      return;
    }
    this.activeTask.set(undefined);
    this.expireApprovals(taskId);
    if (payload.error) {
      this.append({ kind: 'error', id, error: payload.error });
    } else if (payload.outcome === 'cancelled') {
      this.append({ kind: 'note', id, text: 'You stopped this task.' });
    }
    this.save();
  }

  private handleConnectionLoss(): void {
    const taskId = this.activeTask();
    for (const item of this.entries()) {
      if (item.kind === 'approval') {
        this.settleApproval(item.approval.requestId, 'expired');
      }
    }
    if (taskId) {
      this.activeTask.set(undefined);
      this.append({
        kind: 'error',
        id: `${taskId}-disconnected`,
        error: toErrorDetails(new IrtiqaError('BRIDGE_DISCONNECTED')),
      });
    }
  }

  private expireApprovals(taskId: string): void {
    for (const item of this.entries()) {
      if (item.kind === 'approval' && item.approval.taskId === taskId) {
        this.settleApproval(item.approval.requestId, 'expired');
      }
    }
  }

  private settleApproval(requestId: string, state: ApprovalState): void {
    this.entries.update((items) =>
      items.map((item) =>
        item.kind === 'approval' &&
        item.state === 'pending' &&
        item.approval.requestId === requestId
          ? { ...item, state }
          : item,
      ),
    );
  }

  private append(item: ConversationItem): void {
    this.entries.update((items) => [...items, item]);
  }

  private upsert(updated: ConversationItem): void {
    this.entries.update((items) =>
      items.some(({ id }) => id === updated.id)
        ? items.map((item) => (item.id === updated.id ? updated : item))
        : [...items, updated],
    );
  }
}
