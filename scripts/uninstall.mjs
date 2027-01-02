import { developmentConfig, installDirectory, NATIVE_HOST } from './paths.mjs';
import { removeBridge } from './remove-bridge.mjs';

await removeBridge(NATIVE_HOST, installDirectory);

console.log('Bridge removed.');
console.log(`Your configuration was kept: ${developmentConfig}`);
