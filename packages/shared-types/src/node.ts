import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';

export function runtimeDirectory(): string {
  const { XDG_RUNTIME_DIR } = process.env;
  return XDG_RUNTIME_DIR
    ? join(XDG_RUNTIME_DIR, 'orbit-ai')
    : join(tmpdir(), `orbit-ai-${userInfo().uid}`);
}

export function endpointFile(): string {
  return join(runtimeDirectory(), 'bridge.json');
}
