import { IrtiqaError } from '@irtiqa/shared-types';
import type { ApprovalService } from '../approvals/approval-service';
import type { PolicyStore } from '../configuration/policy-store';
import type { SendToExtension } from '../native-messaging/native-channel';
import { Task, type TaskRegistry } from './task-registry';

export class TerminalService {
  readonly token = crypto.randomUUID();
  private readonly authorizations = new Map<string, Promise<Task>>();

  constructor(
    private readonly policy: PolicyStore,
    private readonly tasks: TaskRegistry,
    private readonly approvals: ApprovalService,
    private readonly send: SendToExtension,
  ) {}

  taskFor(connectionId: string): Promise<Task> {
    const { allowTerminalSessions, maxBrowserActionsPerTask } = this.policy.current.claude;
    if (!allowTerminalSessions) {
      throw new IrtiqaError('FEATURE_DISABLED');
    }
    const sessionId = `terminal-${connectionId}`;
    const active = this.tasks.forSession(sessionId);
    if (active?.hasReached(maxBrowserActionsPerTask)) {
      active.cancel();
    } else if (active) {
      return this.authorizations.get(sessionId) ?? Promise.resolve(active);
    }
    const authorization = this.authorize(sessionId).finally(() =>
      this.authorizations.delete(sessionId),
    );
    this.authorizations.set(sessionId, authorization);
    return authorization;
  }

  end(connectionId: string): void {
    this.tasks.cancel(`terminal-${connectionId}`);
  }

  private async authorize(sessionId: string): Promise<Task> {
    const { taskTimeoutSeconds, maxBrowserActionsPerTask } = this.policy.current.claude;
    const task = this.tasks.start(new Task(sessionId, taskTimeoutSeconds));
    task.signal.addEventListener('abort', () => {
      this.tasks.finish(task);
      this.send({ type: 'TASK_CANCEL', ...task.context, payload: {} });
    });
    try {
      await this.approvals.request(task, crypto.randomUUID(), {
        kind: 'terminalSession',
        action: 'Connect terminal session',
        target: `Current tab, up to ${maxBrowserActionsPerTask} actions`,
      });
      return task;
    } catch (error) {
      task.cancel();
      throw error;
    }
  }
}
