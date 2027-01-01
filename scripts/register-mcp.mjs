import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { findClaude } from './find-claude.mjs';
import { installDirectory, MCP_SERVER } from './paths.mjs';

const server = join(installDirectory, 'browser-mcp.mjs');

if (process.argv.includes('--remove')) {
  runClaude(['mcp', 'remove', '--scope', 'user', MCP_SERVER]);
} else if (existsSync(server)) {
  runClaude(['mcp', 'add', '--scope', 'user', MCP_SERVER, '--', process.execPath, server]);
} else {
  console.error('The bridge is not installed. Run "npm run bridge:install" first.');
  process.exit(1);
}

function runClaude(args) {
  const claude = findClaude() || 'claude';
  const [command, ...prefix] = claude.endsWith('.js') ? [process.execPath, claude] : [claude];
  execFileSync(command, [...prefix, ...args], { stdio: 'inherit' });
}
