import { homedir } from 'node:os';
import type { Readable, Writable } from 'node:stream';
import { type ExtensionMessage, type MessageOf, PROTOCOL_VERSION } from '@irtiqa/messaging-protocol';
import { IrtiqaError, toErrorDetails } from '@irtiqa/shared-types';
import { ApprovalService } from './approvals/approval-service';
import { BrowserActionService } from './browser-actions/browser-action-service';
import { ExtensionBrowser } from './browser-actions/extension-browser';
import type { ClaudeClient } from './claude/claude-client';
import { SourceCodeGuard } from './claude/source-code-guard';
import type { LoadedConfiguration } from './configuration/load-configuration';
import { PolicyStore } from './configuration/policy-store';
import { IpcServer, type ToolCall } from './ipc/ipc-server';
import { NativeChannel } from './native-messaging/native-channel';
import { ContentMonitor } from './security/content-monitor';
import { ChatService } from './sessions/chat-service';
import { ProjectCatalog } from './sessions/project-catalog';
import { type Task, TaskRegistry } from './sessions/task-registry';
import { TerminalService } from './sessions/terminal-service';

export interface BridgeDependencies {
  input: Readable;
  output: Writable;
  loadConfiguration: () => Promise<LoadedConfiguration>;
  createClaude: (policy: PolicyStore, sourceCode: SourceCodeGuard) => ClaudeClient;
}

export class Bridge {
  private readonly policy = new PolicyStore();
  private readonly tasks = new TaskRegistry();
  private readonly channel: NativeChannel;
  private readonly approvals: ApprovalService;
  private readonly browser: ExtensionBrowser;
  private readonly actions: BrowserActionService;
  private readonly claude: ClaudeClient;
  private readonly projects: ProjectCatalog;
  private readonly chat: ChatService;
  private readonly terminal: TerminalService;
  private readonly ipc: IpcServer;
  private ready = false;

  constructor(private readonly dependencies: BridgeDependencies) {
    this.channel = new NativeChannel(dependencies.input, dependencies.output);
    const { send } = this.channel;
    this.approvals = new ApprovalService(this.policy, send);
    this.browser = new ExtensionBrowser(this.policy, send);
    const monitor = new ContentMonitor(send);
    this.actions = new BrowserActionService(
      this.policy,
      this.approvals,
      this.browser,
      monitor,
      send,
    );
    this.claude = dependencies.createClaude(
      this.policy,
      new SourceCodeGuard(this.policy, this.approvals, send),
    );
    this.terminal = new TerminalService(this.policy, this.tasks, this.approvals, send);
    this.ipc = new IpcServer(
      (call) => this.handleToolCall(call),
      (connectionId) => this.terminal.end(connectionId),
    );
    this.projects = new ProjectCatalog(this.policy);
    this.chat = new ChatService(
      this.policy,
      this.claude,
      this.tasks,
      this.projects,
      monitor,
      send,
      this.ipc.socketPath,
    );
  }

  async start(onClose: () => void): Promise<void> {
    await this.ipc.start();
    this.channel.listen((message) => void this.handle(message), onClose);
  }

  async stop(): Promise<void> {
    this.tasks.cancelAll();
    this.chat.endAll();
    await this.ipc.stop();
  }

  private async handle(message: ExtensionMessage): Promise<void> {
    if (message.type === 'CONNECTION_INIT') {
      await this.connect(message);
      return;
    }
    if (!this.ready) {
      this.channel.send({ type: 'ERROR', payload: toErrorDetails(new IrtiqaError('TASK_NOT_AUTHORIZED')) });
      return;
    }
    switch (message.type) {
      case 'CHAT_REQUEST':
        return this.chat.handle(message);
      case 'APPROVAL_RESPONSE':
        return this.approvals.answer(message);
      case 'BROWSER_TARGET_RESULT':
      case 'BROWSER_ACTION_RESULT':
        return this.browser.receive(message);
      case 'TASK_CANCEL':
        return this.tasks.cancel(message.sessionId, message.taskId);
      case 'SESSION_END':
        return this.chat.end(message.sessionId);
      case 'SESSION_DELETE':
        return this.chat.delete(message);
      case 'PROJECT_LIST_REQUEST':
        return this.channel.send({
          type: 'PROJECT_LIST',
          payload: { projects: await this.projects.list() },
        });
    }
  }

  private async connect({ payload }: MessageOf<'CONNECTION_INIT'>): Promise<void> {
    if (this.ready) {
      this.policy.applyUserRestrictions(payload.disabledFeatures);
      return;
    }
    try {
      if (payload.protocolVersion !== PROTOCOL_VERSION) {
        throw new IrtiqaError('INVALID_MESSAGE');
      }
      const { configuration, source } = await this.dependencies.loadConfiguration();
      this.policy.load(configuration);
      const method = await this.claude.detectAuthentication();
      if (!configuration.claude.allowedAuthentication.includes(method)) {
        throw new IrtiqaError('CLAUDE_AUTHENTICATION_NOT_APPROVED');
      }
      if (configuration.claude.allowTerminalSessions) {
        await this.ipc.publishEndpoint(this.terminal.token);
      }
      this.policy.applyUserRestrictions(payload.disabledFeatures);
      this.ready = true;
      this.channel.send({
        type: 'CONNECTION_STATUS',
        payload: {
          state: 'connected',
          policy: configuration,
          policySource: source,
          home: homedir(),
        },
      });
    } catch (error) {
      const details = toErrorDetails(error);
      this.channel.send({
        type: 'CONNECTION_STATUS',
        payload: { state: stateFor(details.code), error: details },
      });
    }
  }

  private async handleToolCall(call: ToolCall): Promise<unknown> {
    if (!this.ready) {
      throw new IrtiqaError('TASK_NOT_AUTHORIZED');
    }
    const task = await this.taskFor(call);
    const cancel = () => task.cancel();
    call.signal.addEventListener('abort', cancel, { once: true });
    if (call.signal.aborted) {
      cancel();
    }
    try {
      return await this.actions.execute(task, { tool: call.tool, input: call.input });
    } finally {
      call.signal.removeEventListener('abort', cancel);
    }
  }

  private async taskFor({ token, connectionId }: ToolCall): Promise<Task> {
    if (token === this.terminal.token) {
      return this.terminal.taskFor(connectionId);
    }
    const sessionId = this.chat.sessionForToken(token);
    const task = sessionId && this.tasks.forSession(sessionId);
    if (!task) {
      throw new IrtiqaError('TASK_NOT_AUTHORIZED');
    }
    return task;
  }
}

function stateFor(code: string) {
  if (code === 'INVALID_CONFIGURATION' || code === 'CLAUDE_AUTHENTICATION_NOT_APPROVED') {
    return 'restricted';
  }
  return code.startsWith('CLAUDE_') ? 'claudeUnavailable' : 'error';
}
