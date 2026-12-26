import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { installDirectory, MCP_SERVER } from './paths.mjs';

const server = join(installDirectory, 'browser-mcp.mjs');

if (process.argv.includes('--remove')) {
  execFileSync('claude', ['mcp', 'remove', '--scope', 'user', MCP_SERVER], { stdio: 'inherit' });
} else if (existsSync(server)) {
  execFileSync(
    'claude',
    ['mcp', 'add', '--scope', 'user', MCP_SERVER, '--', process.execPath, server],
    { stdio: 'inherit' },
  );
} else {
  console.error('The bridge is not installed. Run "npm run bridge:install" first.');
  process.exit(1);
}
