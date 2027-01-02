import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Bridge } from './bridge';
import { AgentSdkClient } from './claude/agent-sdk-client';
import { loadConfiguration } from './configuration/load-configuration';

const callerOrigin = process.argv[2];
const { IRTIQA_EXTENSION_ID: extensionId, IRTIQA_CLAUDE_PATH: claudeExecutable = '' } = process.env;

if (!extensionId || callerOrigin !== `chrome-extension://${extensionId}/`) {
  console.error('The bridge can only be started by the approved browser extension.');
  process.exit(1);
}

console.log = console.error;

const bridge = new Bridge({
  input: process.stdin,
  output: process.stdout,
  loadConfiguration,
  createClaude: (policy, sourceCode) =>
    new AgentSdkClient(
      {
        claudeExecutable,
        mcpServerScript: join(dirname(fileURLToPath(import.meta.url)), 'browser-mcp.mjs'),
      },
      policy,
      sourceCode,
    ),
});

let stopping = false;
const stop = () => {
  if (!stopping) {
    stopping = true;
    void bridge.stop().finally(() => process.exit(0));
  }
};

process.on('SIGTERM', stop);
process.on('SIGINT', stop);
await bridge.start(stop);
