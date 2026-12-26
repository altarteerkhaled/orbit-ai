import { describe, expect, it } from 'vitest';
import { TaskAuthorizations } from './task-authorizations';

const scope = { sessionId: 's', taskId: 't', requestId: 'r' };

function setup({ expiresAt = Date.now() + 60_000, kind = 'browserAction' as const } = {}) {
  const tasks = new TaskAuthorizations();
  tasks.expectApproval({ ...scope, payload: { kind, action: 'a', target: 'b', expiresAt } });
  return tasks;
}

const respond = (approved: boolean, overrides = {}) =>
  ({ type: 'APPROVAL_RESPONSE', ...scope, ...overrides, payload: { approved } }) as const;

describe('extension approvals', () => {
  it('consumes an approval exactly once', () => {
    const tasks = setup();
    tasks.recordApproval(respond(true), 1);
    expect(() => tasks.consumeApproval('t', 'r')).not.toThrow();
    expect(() => tasks.consumeApproval('t', 'r')).toThrow();
  });

  it.each([
    ['rejected', respond(false)],
    ['from another task', respond(true, { taskId: 'other' })],
    ['for another request', respond(true, { requestId: 'other' })],
  ])('ignores approvals %s', (_name, response) => {
    const tasks = setup();
    tasks.recordApproval(response, 1);
    expect(() => tasks.consumeApproval('t', 'r')).toThrow();
  });

  it('ignores expired and revoked approvals', () => {
    const expired = setup({ expiresAt: Date.now() - 1 });
    expired.recordApproval(respond(true), 1);
    expect(() => expired.consumeApproval('t', 'r')).toThrow();
    const revoked = setup();
    revoked.recordApproval(respond(true), 1);
    revoked.revoke('t');
    expect(() => revoked.consumeApproval('t', 'r')).toThrow();
  });

  it('binds tasks to one tab', () => {
    const tasks = new TaskAuthorizations();
    expect(() => tasks.tabFor('t')).toThrow();
    tasks.authorize('t', 7);
    expect(tasks.tabFor('t')).toBe(7);
  });
});
