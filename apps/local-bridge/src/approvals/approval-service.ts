import { type MessageOf, PendingRequests } from '@irtiqa/messaging-protocol';
import { IrtiqaError } from '@irtiqa/shared-types';
import type { PolicyStore } from '../configuration/policy-store';
import type { SendToExtension } from '../native-messaging/native-channel';
import type { Task } from '../sessions/task-registry';

type ApprovalPrompt = Omit<MessageOf<'APPROVAL_REQUIRED'>['payload'], 'expiresAt'>;

export class ApprovalService {
  private readonly pending = new PendingRequests<boolean>();

  constructor(
    private readonly policy: PolicyStore,
    private readonly send: SendToExtension,
  ) {}

  async request(task: Task, requestId: string, prompt: ApprovalPrompt): Promise<void> {
    const timeoutMs = this.policy.current.claude.approvalTimeoutSeconds * 1_000;
    const answer = this.pending.wait(approvalKey({ ...task.context, requestId }), {
      timeoutMs,
      timeoutError: new IrtiqaError('APPROVAL_EXPIRED'),
      signal: task.signal,
    });
    this.send({
      type: 'APPROVAL_REQUIRED',
      ...task.context,
      requestId,
      payload: { ...prompt, expiresAt: Date.now() + timeoutMs },
    });
    if (!(await answer)) {
      throw new IrtiqaError('APPROVAL_REJECTED');
    }
  }

  answer(response: MessageOf<'APPROVAL_RESPONSE'>): void {
    this.pending.settle(approvalKey(response), response.payload.approved);
  }
}

function approvalKey(scope: { sessionId: string; taskId: string; requestId: string }): string {
  return [scope.sessionId, scope.taskId, scope.requestId].join('/');
}
