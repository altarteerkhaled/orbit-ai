import { type ErrorDetails, toErrorDetails } from './errors';

export type Result<T> = { ok: true; value: T } | { ok: false; error: ErrorDetails };

export async function captureResult<T>(operation: () => T | Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await operation() };
  } catch (error) {
    return { ok: false, error: toErrorDetails(error) };
  }
}
