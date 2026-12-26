import { readFile } from 'node:fs/promises';
import { type BridgeEndpoint, bridgeEndpointSchema } from '@orbit/messaging-protocol';
import { OrbitError } from '@orbit/shared-types';
import { endpointFile } from '@orbit/shared-types/node';

export async function locateBridge(): Promise<BridgeEndpoint> {
  const { ORBIT_BRIDGE_SOCKET: socketPath, ORBIT_BRIDGE_TOKEN: token } = process.env;
  if (socketPath && token) {
    return { socketPath, token };
  }
  try {
    return bridgeEndpointSchema.parse(JSON.parse(await readFile(endpointFile(), 'utf8')));
  } catch {
    throw new OrbitError(
      'BRIDGE_DISCONNECTED',
      'The browser is not connected. Open the extension side panel first.',
    );
  }
}
