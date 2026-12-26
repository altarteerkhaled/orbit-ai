import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const NATIVE_HOST = 'com.orbit_ai.bridge';
export const MCP_SERVER = 'orbit-browser';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const dist = join(root, 'dist');
export const extensionSource = join(root, 'apps/browser-extension');
export const extensionOutput = join(dist, 'extension');
export const bridgeOutput = join(dist, 'bridge');

export const installDirectory = join(homedir(), '.local/share/orbit-ai');
export const developmentConfig = join(homedir(), '.config/orbit-ai/config.json');

export const nativeHostManifests = ['google-chrome', 'google-chrome-for-testing', 'chromium'].map(
  (browser) => ({
    profile: join(homedir(), '.config', browser),
    manifest: join(homedir(), '.config', browser, 'NativeMessagingHosts', `${NATIVE_HOST}.json`),
  }),
);
