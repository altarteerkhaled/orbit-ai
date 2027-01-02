import type { MessageOf, Project } from '@irtiqa/messaging-protocol';
import { assertAutoModeAllowed, assertFeature, assertOriginAllowed } from '@irtiqa/policy-engine';
import { IrtiqaError, toErrorDetails } from '@irtiqa/shared-types';
import type { ClaudeClient, ClaudeConversation } from '../claude/claude-client';
import { composePrompt } from '../claude/compose-prompt';
import type { PolicyStore } from '../configuration/policy-store';
import type { SendToExtension } from '../native-messaging/native-channel';
import type { ContentMonitor } from '../security/content-monitor';
import type { ProjectCatalog } from './project-catalog';
import { Task, type TaskRegistry } from './task-registry';

type ChatRequest = MessageOf<'CHAT_REQUEST'>;

interface Session {
  conversation: ClaudeConversation;
  project?: Project;
  token: string;
  idleTimer?: NodeJS.Timeout;
}

export class ChatService {
  private readonly sessions = new Map<string, Session>();

  constructor(
    private readonly policy: PolicyStore,
    private readonly claude: ClaudeClient,
    private readonly tasks: TaskRegistry,
    private readonly projects: ProjectCatalog,
    private readonly monitor: ContentMonitor,
    private readonly send: SendToExtension,
    private readonly bridgeSocket: string,
  ) {}

  async handle(request: ChatRequest): Promise<void> {
    const { sessionId, taskId } = request;
    const complete = (payload: MessageOf<'CHAT_RESPONSE_COMPLETE'>['payload']) =>
      this.send({ type: 'CHAT_RESPONSE_COMPLETE', sessionId, taskId, payload });

    let task: Task | undefined;
    try {
      this.assertPermitted(request);
      task = this.tasks.start(
        new Task(sessionId, this.policy.current.claude.taskTimeoutSeconds, taskId),
      );
      if (request.payload.autoMode) {
        task.enableAutoMode();
      }
      const session = await this.openSession(request);
      clearTimeout(session.idleTimer);
      const { page, notes = [] } = request.payload;
      this.monitor.inspect(task, [page, ...notes.map(({ element }) => element)]);
      await session.conversation.send(composePrompt(request.payload), task.signal, (text) =>
        this.send({ type: 'CHAT_RESPONSE_CHUNK', sessionId, taskId, payload: { text } }),
      );
      task.signal.throwIfAborted();
      complete({ outcome: 'completed' });
    } catch (error) {
      const details = toErrorDetails(task?.signal.aborted ? task.signal.reason : error);
      complete(
        details.code === 'TASK_CANCELLED'
          ? { outcome: 'cancelled' }
          : { outcome: 'failed', error: details },
      );
    } finally {
      if (task) {
        this.tasks.finish(task);
        this.scheduleExpiry(sessionId);
      }
    }
  }

  sessionForToken(token: string): string | undefined {
    for (const [sessionId, session] of this.sessions) {
      if (session.token === token) {
        return sessionId;
      }
    }
    return undefined;
  }

  end(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    this.tasks.cancel(sessionId);
    clearTimeout(session?.idleTimer);
    session?.conversation.close();
    this.sessions.delete(sessionId);
  }

  async delete({ sessionId, payload }: MessageOf<'SESSION_DELETE'>): Promise<void> {
    this.end(sessionId);
    await this.claude.deleteConversation(sessionId, payload.projectDirectory);
  }

  endAll(): void {
    for (const sessionId of [...this.sessions.keys()]) {
      this.end(sessionId);
    }
  }

  private assertPermitted({ payload }: ChatRequest): void {
    const policy = this.policy.current;
    assertFeature(policy, 'chat');
    if (payload.autoMode) {
      assertAutoModeAllowed(policy);
    }
    if (payload.page) {
      assertOriginAllowed(policy, payload.page.url);
    }
    for (const { element } of payload.notes ?? []) {
      assertFeature(policy, 'elementInspector');
      assertOriginAllowed(policy, element.url);
    }
  }

  private async openSession({ sessionId, payload }: ChatRequest): Promise<Session> {
    const project = payload.projectDirectory
      ? await this.projects.require(payload.projectDirectory)
      : undefined;
    const existing = this.sessions.get(sessionId);
    if (existing && !existing.conversation.closed) {
      if (project?.directory !== existing.project?.directory) {
        throw new IrtiqaError('PROJECT_CHANGED');
      }
      return existing;
    }

    const persist = this.policy.current.privacy.persistConversations;
    if (payload.continues && !persist) {
      throw new IrtiqaError('SESSION_EXPIRED');
    }
    const token = crypto.randomUUID();
    const session: Session = {
      token,
      project,
      conversation: this.claude.startConversation({
        sessionId,
        resume: payload.continues,
        persist,
        project,
        bridgeSocket: this.bridgeSocket,
        bridgeToken: token,
        currentTask: () => this.tasks.forSession(sessionId),
      }),
    };
    this.sessions.set(sessionId, session);
    return session;
  }

  private scheduleExpiry(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      clearTimeout(session.idleTimer);
      session.idleTimer = setTimeout(
        () => this.end(sessionId),
        this.policy.current.claude.sessionTimeoutSeconds * 1_000,
      );
    }
  }
}
