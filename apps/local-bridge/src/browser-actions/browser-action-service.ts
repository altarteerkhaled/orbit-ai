import {
  type BrowserAction,
  browserActionSchema,
  browserTools,
  type PageTarget,
} from '@irtiqa/messaging-protocol';
import { assertToolEnabled, authorizeBrowserAction } from '@irtiqa/policy-engine';
import { IrtiqaError, toErrorDetails } from '@irtiqa/shared-types';
import type { ApprovalService } from '../approvals/approval-service';
import type { PolicyStore } from '../configuration/policy-store';
import type { SendToExtension } from '../native-messaging/native-channel';
import type { Task } from '../sessions/task-registry';
import type { ContentMonitor } from '../security/content-monitor';
import { describeAction } from './describe-action';
import type { ExtensionBrowser } from './extension-browser';

export class BrowserActionService {
  constructor(
    private readonly policy: PolicyStore,
    private readonly approvals: ApprovalService,
    private readonly browser: ExtensionBrowser,
    private readonly monitor: ContentMonitor,
    private readonly send: SendToExtension,
  ) {}

  execute(task: Task, candidate: { tool: string; input: unknown }): Promise<unknown> {
    const parsed = browserActionSchema.safeParse(candidate);
    if (!parsed.success) {
      throw new IrtiqaError('INVALID_MESSAGE', parsed.error.issues[0]?.message);
    }
    return task.runExclusive(() => this.run(task, parsed.data));
  }

  private async run(task: Task, action: BrowserAction): Promise<unknown> {
    const requestId = crypto.randomUUID();
    const report = this.activityReporter(task, requestId, action);
    report('running');
    try {
      assertToolEnabled(this.policy.current, action.tool);
      task.countAction(this.policy.current.claude.maxBrowserActionsPerTask);

      const target = await this.browser.resolveTarget(task, requestId, action);
      report('running', target);
      const { requiresApproval } = authorizeBrowserAction(this.policy.current, action, target, task);
      const changesPage = !browserTools[action.tool].readOnly;
      if (requiresApproval || (changesPage && task.suspicious)) {
        report('awaitingApproval', target);
        await this.approvals.request(task, requestId, {
          kind: 'browserAction',
          ...describeAction(action, target),
          website: new URL(target.url).host,
        });
        report('running', target);
      }

      const output = await this.browser.perform(task, requestId, action, target);
      const verified = browserTools[action.tool].output.parse(output);
      this.monitor.inspect(task, verified);
      report('succeeded', target);
      return verified;
    } catch (error) {
      report('failed', undefined, error);
      throw error;
    }
  }

  private activityReporter(task: Task, requestId: string, action: BrowserAction) {
    let summary: string = browserTools[action.tool].title;
    return (
      status: 'running' | 'awaitingApproval' | 'succeeded' | 'failed',
      target?: PageTarget,
      error?: unknown,
    ) => {
      if (target) {
        const { action: name, target: subject } = describeAction(action, target);
        summary = `${name}: ${subject}`;
      }
      this.send({
        type: 'ACTIVITY_UPDATE',
        ...task.context,
        requestId,
        payload: {
          tool: action.tool,
          status,
          summary,
          ...(error !== undefined && { error: toErrorDetails(error) }),
        },
      });
    };
  }
}
