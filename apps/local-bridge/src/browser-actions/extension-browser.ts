import {
  type BrowserAction,
  type MessageOf,
  type PageTarget,
  PendingRequests,
} from '@irtiqa/messaging-protocol';
import { IrtiqaError, type Result } from '@irtiqa/shared-types';
import type { PolicyStore } from '../configuration/policy-store';
import type { SendToExtension } from '../native-messaging/native-channel';
import type { Task } from '../sessions/task-registry';

type BrowserResult = MessageOf<'BROWSER_TARGET_RESULT' | 'BROWSER_ACTION_RESULT'>;

export class ExtensionBrowser {
  private readonly targets = new PendingRequests<Result<PageTarget>>();
  private readonly actions = new PendingRequests<Result<unknown>>();

  constructor(
    private readonly policy: PolicyStore,
    private readonly send: SendToExtension,
  ) {}

  async resolveTarget(task: Task, requestId: string, action: BrowserAction): Promise<PageTarget> {
    const result = this.targets.wait(requestId, this.waitOptions(task));
    this.send({
      type: 'BROWSER_TARGET_REQUEST',
      ...task.context,
      requestId,
      payload: { action },
    });
    return unwrap(await result);
  }

  async perform(
    task: Task,
    requestId: string,
    action: BrowserAction,
    target: PageTarget,
  ): Promise<unknown> {
    const result = this.actions.wait(requestId, this.waitOptions(task));
    this.send({
      type: 'BROWSER_ACTION_REQUEST',
      ...task.context,
      requestId,
      payload: { action, target },
    });
    return unwrap(await result);
  }

  receive(message: BrowserResult): void {
    if (message.type === 'BROWSER_TARGET_RESULT') {
      this.targets.settle(message.requestId, message.payload);
    } else {
      this.actions.settle(message.requestId, message.payload as Result<unknown>);
    }
  }

  private waitOptions(task: Task) {
    return {
      timeoutMs: this.policy.current.claude.actionTimeoutSeconds * 1_000,
      signal: task.signal,
    };
  }
}

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) {
    throw new IrtiqaError(result.error.code, result.error.message);
  }
  return result.value;
}
