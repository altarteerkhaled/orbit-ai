import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const NATIVE_HOST = 'com.irtiqa.bridge';
export const MCP_SERVER = 'irtiqa-browser';

export const isWindows = process.platform === 'win32';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const dist = join(root, 'dist');
export const extensionSource = join(root, 'apps/browser-extension');
export const extensionOutput = join(dist, 'extension');
export const bridgeOutput = join(dist, 'bridge');

export const installDirectory = join(homedir(), '.local/share/irtiqa');
export const developmentConfig = join(homedir(), '.config/irtiqa/config.json');

export const administratorConfig = isWindows
  ? join(process.env.ProgramW6432 ?? 'C:\\Program Files', 'irtiqa', 'config.json')
  : '/etc/irtiqa/config.json';

/** Where versions named Orbit AI kept their files. The installer moves from here. */
export const previous = {
  host: 'com.orbit_ai.bridge',
  installDirectory: join(homedir(), '.local/share/orbit-ai'),
  developmentConfig: join(homedir(), '.config/orbit-ai/config.json'),
  administratorConfig: isWindows
    ? join(process.env.ProgramW6432 ?? 'C:\\Program Files', 'orbit-ai', 'config.json')
    : '/etc/orbit-ai/config.json',
};

// Windows browsers find the bridge through the registry, Linux browsers through a file.
export const windowsHostManifest = join(installDirectory, `${NATIVE_HOST}.json`);
export const registryKeys = registryKeysFor(NATIVE_HOST);

export function systemTool(name) {
  return join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', name);
}

export const nativeHostManifests = nativeHostManifestsFor(NATIVE_HOST);

export function registryKeysFor(host) {
  return ['Google\\Chrome', 'Chromium'].map(
    (browser) => `HKCU\\Software\\${browser}\\NativeMessagingHosts\\${host}`,
  );
}

export function nativeHostManifestsFor(host) {
  return ['google-chrome', 'google-chrome-for-testing', 'chromium'].map((browser) => ({
    profile: join(homedir(), '.config', browser),
    manifest: join(homedir(), '.config', browser, 'NativeMessagingHosts', `${host}.json`),
  }));
}
