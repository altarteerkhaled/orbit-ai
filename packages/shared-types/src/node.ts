import { homedir, tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';

export const isWindows = process.platform === 'win32';

export function runtimeDirectory(): string {
  const { XDG_RUNTIME_DIR } = process.env;
  if (XDG_RUNTIME_DIR) {
    return join(XDG_RUNTIME_DIR, 'orbit-ai');
  }
  return isWindows
    ? join(homedir(), '.local/share/orbit-ai/run')
    : join(tmpdir(), `orbit-ai-${userInfo().uid}`);
}

export function bridgeSocketPath(pid = process.pid): string {
  return isWindows
    ? `\\\\.\\pipe\\orbit-ai-bridge-${pid}`
    : join(runtimeDirectory(), `bridge-${pid}.sock`);
}

export function endpointFile(): string {
  return join(runtimeDirectory(), 'bridge.json');
}
