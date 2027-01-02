import { readFile } from 'node:fs/promises';
import { type BridgeEndpoint, bridgeEndpointSchema } from '@irtiqa/messaging-protocol';
import { IrtiqaError } from '@irtiqa/shared-types';
import { endpointFile } from '@irtiqa/shared-types/node';

export async function locateBridge(): Promise<BridgeEndpoint> {
  const { IRTIQA_BRIDGE_SOCKET: socketPath, IRTIQA_BRIDGE_TOKEN: token } = process.env;
  if (socketPath && token) {
    return { socketPath, token };
  }
  try {
    return bridgeEndpointSchema.parse(JSON.parse(await readFile(endpointFile(), 'utf8')));
  } catch {
    throw new IrtiqaError(
      'BRIDGE_DISCONNECTED',
      'The browser is not connected. Open the extension side panel first.',
    );
  }
}
