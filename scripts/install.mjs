import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, copyFile, cp, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { extensionId } from './extension-id.mjs';
import {
  bridgeOutput,
  developmentConfig,
  installDirectory,
  NATIVE_HOST,
  nativeHostManifests,
  root,
} from './paths.mjs';

if (Number(process.versions.node.split('.')[0]) < 20) {
  fail('Node.js 20.19 or newer is required.');
}
if (!existsSync(join(bridgeOutput, 'bridge.mjs'))) {
  fail('The bridge is not built. Run "npm run build" first.');
}

const id = process.env.ORBIT_EXTENSION_ID ?? (await extensionId());
const claude = process.env.ORBIT_CLAUDE_PATH ?? findClaude();
const launcher = join(installDirectory, 'orbit-bridge');

await mkdir(installDirectory, { recursive: true, mode: 0o700 });
await cp(bridgeOutput, installDirectory, { recursive: true });
await writeFile(
  launcher,
  [
    '#!/bin/sh',
    `export ORBIT_EXTENSION_ID=${quote(id)}`,
    `export ORBIT_CLAUDE_PATH=${quote(claude)}`,
    `exec ${quote(process.execPath)} ${quote(join(installDirectory, 'bridge.mjs'))} "$@"`,
    '',
  ].join('\n'),
);
await chmod(launcher, 0o700);

const hostManifest = {
  name: NATIVE_HOST,
  description: 'Orbit AI local bridge',
  path: launcher,
  type: 'stdio',
  allowed_origins: [`chrome-extension://${id}/`],
};
const targets = nativeHostManifests.filter(({ profile }) => existsSync(profile));
for (const { manifest } of targets) {
  await mkdir(dirname(manifest), { recursive: true });
  await writeFile(manifest, `${JSON.stringify(hostManifest, null, 2)}\n`);
}

if (!existsSync(developmentConfig) && !existsSync('/etc/orbit-ai/config.json')) {
  await mkdir(dirname(developmentConfig), { recursive: true, mode: 0o700 });
  await copyFile(join(root, 'config/development.config.json'), developmentConfig);
  await chmod(developmentConfig, 0o600);
}

console.log(`Bridge installed in ${installDirectory}`);
console.log(`Extension ID: ${id}`);
console.log(`Claude Code: ${claude || 'not found, install it and run this script again'}`);
console.log(
  targets.length > 0
    ? `Registered for:\n${targets.map(({ manifest }) => `  ${manifest}`).join('\n')}`
    : 'No supported browser profile was found. Start the browser once and run this script again.',
);

function findClaude() {
  try {
    return execFileSync('/bin/sh', ['-c', 'command -v claude'], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function quote(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
