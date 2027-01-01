import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { isWindows, systemTool } from './paths.mjs';

export function findClaude() {
  return isWindows ? findOnWindows() : run('/bin/sh', ['-c', 'command -v claude']);
}

// npm installs a claude.cmd wrapper, which Node.js cannot start directly.
// Use the program behind it instead.
function findOnWindows() {
  const found = run(systemTool('where.exe'), ['$PATH:claude']).split(/\r?\n/).filter(Boolean);
  const candidates = found.flatMap((path) => {
    if (/\.exe$/i.test(path)) {
      return [path];
    }
    const npmPackage = join(dirname(path), 'node_modules/@anthropic-ai/claude-code');
    return [join(npmPackage, 'bin/claude.exe'), join(npmPackage, 'cli.js')];
  });
  return [...candidates, join(homedir(), '.local/bin/claude.exe')].find(existsSync) ?? '';
}

function run(command, args) {
  try {
    return execFileSync(command, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}
