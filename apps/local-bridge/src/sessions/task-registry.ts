import { IrtiqaError } from '@irtiqa/shared-types';

export class Task {
  readonly id: string;
  suspicious = false;
  private autoModeRequested = false;
  private readonly controller = new AbortController();
  private readonly timer: NodeJS.Timeout;
  private queue: Promise<unknown> = Promise.resolve();
  private actionCount = 0;

  constructor(
    readonly sessionId: string,
    timeoutSeconds: number,
    id: string = crypto.randomUUID(),
  ) {
    this.id = id;
    this.timer = setTimeout(
      () => this.cancel(new IrtiqaError('TIMEOUT', 'The task reached its time limit.')),
      timeoutSeconds * 1_000,
    );
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  get context(): { sessionId: string; taskId: string } {
    return { sessionId: this.sessionId, taskId: this.id };
  }

  get autoMode(): boolean {
    return this.autoModeRequested && !this.suspicious;
  }

  enableAutoMode(): void {
    this.autoModeRequested = true;
  }

  cancel(reason: IrtiqaError = new IrtiqaError('TASK_CANCELLED')): void {
    clearTimeout(this.timer);
    this.controller.abort(reason);
  }

  hasReached(limit: number): boolean {
    return this.actionCount >= limit;
  }

  countAction(limit: number): void {
    if (this.hasReached(limit)) {
      throw new IrtiqaError('ACTION_LIMIT_REACHED');
    }
    this.actionCount += 1;
  }

  runExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(() => {
      this.assertActive();
      return operation();
    });
    this.queue = result.catch(() => undefined);
    return result;
  }

  private assertActive(): void {
    if (this.signal.aborted) {
      throw new IrtiqaError('TASK_CANCELLED');
    }
  }
}

export class TaskRegistry {
  private readonly tasksBySession = new Map<string, Task>();

  start(task: Task): Task {
    if (this.tasksBySession.has(task.sessionId)) {
      task.cancel();
      throw new IrtiqaError('TASK_BUSY');
    }
    this.tasksBySession.set(task.sessionId, task);
    return task;
  }

  forSession(sessionId: string): Task | undefined {
    return this.tasksBySession.get(sessionId);
  }

  cancel(sessionId: string, taskId?: string): void {
    const task = this.tasksBySession.get(sessionId);
    if (task && (!taskId || task.id === taskId)) {
      task.cancel();
    }
  }

  finish(task: Task): void {
    task.cancel();
    if (this.tasksBySession.get(task.sessionId) === task) {
      this.tasksBySession.delete(task.sessionId);
    }
  }

  cancelAll(): void {
    for (const task of this.tasksBySession.values()) {
      task.cancel();
    }
  }
}
