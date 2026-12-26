import { join } from 'node:path';
import { Bridge } from '../../apps/local-bridge/src/bridge';
import { loadConfiguration } from '../../apps/local-bridge/src/configuration/load-configuration';
import { ScriptedClaude } from './scripted-claude';

const bridge = new Bridge({
  input: process.stdin,
  output: process.stdout,
  loadConfiguration,
  createClaude: () => new ScriptedClaude(join(import.meta.dirname, 'browser-mcp.mjs')),
});

await bridge.start(() => void bridge.stop().finally(() => process.exit(0)));
