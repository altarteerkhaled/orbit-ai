import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, copyFile, cp, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { extensionId } from './extension-id.mjs';
import { findClaude } from './find-claude.mjs';
import { launcherScript } from './launcher.mjs';
import {
  administratorConfig,
  bridgeOutput,
  developmentConfig,
  installDirectory,
  isWindows,
  NATIVE_HOST,
  nativeHostManifests,
  previous,
  registryKeys,
  root,
  systemTool,
  windowsHostManifest,
} from './paths.mjs';
import { removeBridge } from './remove-bridge.mjs';

if (Number(process.versions.node.split('.')[0]) < 20) {
  fail('Node.js 20.19 or newer is required.');
}
if (!existsSync(join(bridgeOutput, 'bridge.mjs'))) {
  fail('The bridge is not built. Run "npm run build" first.');
}

const id = process.env.IRTIQA_EXTENSION_ID ?? (await extensionId());
const claude = process.env.IRTIQA_CLAUDE_PATH ?? findClaude();
const launcher = join(installDirectory, isWindows ? 'irtiqa-bridge.bat' : 'irtiqa-bridge');

await mkdir(installDirectory, { recursive: true, mode: 0o700 });
await cp(bridgeOutput, installDirectory, { recursive: true });
await writeFile(
  launcher,
  launcherScript({
    windows: isWindows,
    extensionId: id,
    claude,
    node: process.execPath,
    bridge: join(installDirectory, 'bridge.mjs'),
  }),
);
await chmod(launcher, 0o700);

const hostManifest = {
  name: NATIVE_HOST,
  description: 'IRTIQA local bridge',
  path: launcher,
  type: 'stdio',
  allowed_origins: [`chrome-extension://${id}/`],
};
const registered = isWindows ? await registerOnWindows() : await registerOnLinux();

const administered = [administratorConfig, previous.administratorConfig].some(existsSync);
if (!existsSync(developmentConfig) && !administered) {
  await mkdir(dirname(developmentConfig), { recursive: true, mode: 0o700 });
  await copyFile(
    existsSync(previous.developmentConfig)
      ? previous.developmentConfig
      : join(root, 'config/development.config.json'),
    developmentConfig,
  );
  await chmod(developmentConfig, 0o600);
}

await removeBridge(previous.host, previous.installDirectory);

console.log(`Bridge installed in ${installDirectory}`);
console.log(`Extension ID: ${id}`);
console.log(`Claude Code: ${claude || 'not found, install it and run this script again'}`);
console.log(
  registered.length > 0
    ? `Registered for:\n${registered.map((target) => `  ${target}`).join('\n')}`
    : 'No supported browser profile was found. Start the browser once and run this script again.',
);

async function registerOnLinux() {
  const manifests = nativeHostManifests
    .filter(({ profile }) => existsSync(profile))
    .map(({ manifest }) => manifest);
  for (const manifest of manifests) {
    await mkdir(dirname(manifest), { recursive: true });
    await writeHostManifest(manifest);
  }
  return manifests;
}

async function registerOnWindows() {
  await writeHostManifest(windowsHostManifest);
  for (const key of registryKeys) {
    execFileSync(
      systemTool('reg.exe'),
      ['add', key, '/ve', '/t', 'REG_SZ', '/d', windowsHostManifest, '/f'],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    );
  }
  return registryKeys;
}

function writeHostManifest(path) {
  return writeFile(path, `${JSON.stringify(hostManifest, null, 2)}\n`);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
