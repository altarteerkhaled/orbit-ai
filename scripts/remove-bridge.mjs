import { execFileSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { isWindows, nativeHostManifestsFor, registryKeysFor, systemTool } from './paths.mjs';

export async function removeBridge(host, directory) {
  if (isWindows) {
    for (const key of registryKeysFor(host)) {
      try {
        execFileSync(systemTool('reg.exe'), ['delete', key, '/f'], { stdio: 'ignore' });
      } catch {
        // The key does not exist.
      }
    }
  } else {
    await Promise.all(
      nativeHostManifestsFor(host).map(({ manifest }) => rm(manifest, { force: true })),
    );
  }
  await rm(directory, { recursive: true, force: true });
}
