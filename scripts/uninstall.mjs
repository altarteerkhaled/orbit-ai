import { execFileSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import {
  developmentConfig,
  installDirectory,
  isWindows,
  nativeHostManifests,
  registryKeys,
  systemTool,
} from './paths.mjs';

if (isWindows) {
  for (const key of registryKeys) {
    try {
      execFileSync(systemTool('reg.exe'), ['delete', key, '/f'], { stdio: 'ignore' });
    } catch {
      // The key does not exist.
    }
  }
}

await Promise.all([
  rm(installDirectory, { recursive: true, force: true }),
  ...(isWindows ? [] : nativeHostManifests.map(({ manifest }) => rm(manifest, { force: true }))),
]);

console.log('Bridge removed.');
console.log(`Your configuration was kept: ${developmentConfig}`);
