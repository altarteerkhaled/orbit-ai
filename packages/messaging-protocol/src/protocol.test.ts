import { describe, expect, it, vi } from 'vitest';
import {
  browserActionSchema,
  createMessage,
  extensionMessageSchema,
  MessageDeduplicator,
  PendingRequests,
} from './index';

describe('messages', () => {
  const cancel = createMessage({ type: 'TASK_CANCEL', sessionId: 's', taskId: 't', payload: {} });

  it('accepts valid messages', () => {
    expect(extensionMessageSchema.safeParse(cancel).success).toBe(true);
  });

  it.each([
    { ...cancel, type: 'RUN_JAVASCRIPT' },
    { ...cancel, taskId: undefined },
    { ...cancel, unexpected: true },
    { ...cancel, payload: { extra: 1 } },
    null,
  ])('rejects malformed message %#', (candidate) => {
    expect(extensionMessageSchema.safeParse(candidate).success).toBe(false);
  });

  it('detects duplicates', () => {
    const deduplicator = new MessageDeduplicator(2);
    expect(['a', 'a', 'b', 'c', 'a'].map((id) => deduplicator.isDuplicate(id))).toEqual([
      false,
      true,
      false,
      false,
      false,
    ]);
  });
});

describe('browser actions', () => {
  it('applies input defaults', () => {
    expect(browserActionSchema.parse({ tool: 'browser_scroll', input: {} }).input).toEqual({
      direction: 'down',
    });
  });

  it.each([
    { tool: 'browser_evaluate', input: { script: 'alert(1)' } },
    { tool: 'browser_navigate', input: { url: 'javascript:alert(1)' } },
    { tool: 'browser_navigate', input: { url: 'file:///etc/passwd' } },
    { tool: 'browser_click', input: { ref: 'e1', script: 'x' } },
    { tool: 'browser_click', input: {} },
  ])('rejects %j', (candidate) => {
    expect(browserActionSchema.safeParse(candidate).success).toBe(false);
  });
});

describe('pending requests', () => {
  it('correlates responses and ignores unknown ones', async () => {
    const pending = new PendingRequests<string>();
    const response = pending.wait('a', { timeoutMs: 1_000 });
    expect(pending.settle('b', 'wrong')).toBe(false);
    expect(pending.settle('a', 'right')).toBe(true);
    expect(pending.settle('a', 'again')).toBe(false);
    await expect(response).resolves.toBe('right');
  });

  it('times out and cancels', async () => {
    vi.useFakeTimers();
    const pending = new PendingRequests<string>();
    const timedOut = expect(pending.wait('a', { timeoutMs: 50 })).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
    await vi.advanceTimersByTimeAsync(50);
    await timedOut;
    vi.useRealTimers();
    await expect(
      pending.wait('b', { timeoutMs: 1_000, signal: AbortSignal.abort() }),
    ).rejects.toMatchObject({ code: 'TASK_CANCELLED' });
  });
});
