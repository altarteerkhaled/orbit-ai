import { rm } from 'node:fs/promises';
import { developmentConfig, installDirectory, nativeHostManifests } from './paths.mjs';

await Promise.all([
  rm(installDirectory, { recursive: true, force: true }),
  ...nativeHostManifests.map(({ manifest }) => rm(manifest, { force: true })),
]);

console.log('Bridge removed.');
console.log(`Your configuration was kept: ${developmentConfig}`);
