import { IrtiqaError } from '@irtiqa/shared-types';

interface WaitOptions {
  timeoutMs: number;
  timeoutError?: IrtiqaError;
  signal?: AbortSignal;
}

export class PendingRequests<T> {
  private readonly settlers = new Map<string, (value: T) => void>();

  wait(id: string, { timeoutMs, timeoutError, signal }: WaitOptions): Promise<T> {
    return new Promise((resolve, reject) => {
      const finish = (complete: () => void) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        this.settlers.delete(id);
        complete();
      };
      const onAbort = () => finish(() => reject(cancellationReason(signal)));
      const timer = setTimeout(
        () => finish(() => reject(timeoutError ?? new IrtiqaError('TIMEOUT'))),
        timeoutMs,
      );
      this.settlers.set(id, (value) => finish(() => resolve(value)));
      signal?.addEventListener('abort', onAbort);
      if (signal?.aborted) {
        onAbort();
      }
    });
  }

  settle(id: string, value: T): boolean {
    const settle = this.settlers.get(id);
    settle?.(value);
    return settle !== undefined;
  }
}

function cancellationReason(signal?: AbortSignal): IrtiqaError {
  return signal?.reason instanceof IrtiqaError ? signal.reason : new IrtiqaError('TASK_CANCELLED');
}
