import { connect, type Socket } from 'node:net';
import { createInterface } from 'node:readline';
import {
  type BridgeEndpoint,
  type BrowserToolName,
  type IpcRequest,
  type IpcResponse,
  ipcResponseSchema,
  PendingRequests,
} from '@irtiqa/messaging-protocol';
import { IrtiqaError } from '@irtiqa/shared-types';
import { locateBridge } from './locate-bridge';

const CALL_TIMEOUT_MS = 15 * 60_000;

export class BridgeClient {
  private connection?: Promise<{ socket: Socket; token: string }>;
  private readonly pending = new PendingRequests<IpcResponse['result']>();
  private readonly activeCalls = new Set<string>();

  async call(tool: BrowserToolName, input: unknown, signal: AbortSignal): Promise<unknown> {
    const { socket, token } = await this.connect();
    const id = crypto.randomUUID();
    const cancel = () => send(socket, { type: 'cancel', id });

    this.activeCalls.add(id);
    signal.addEventListener('abort', cancel);
    try {
      const response = this.pending.wait(id, { timeoutMs: CALL_TIMEOUT_MS, signal });
      send(socket, { type: 'call', id, token, tool, input });
      const result = await response;
      if (!result.ok) {
        throw new IrtiqaError(result.error.code, result.error.message);
      }
      return result.value;
    } finally {
      signal.removeEventListener('abort', cancel);
      this.activeCalls.delete(id);
    }
  }

  private connect(): Promise<{ socket: Socket; token: string }> {
    this.connection ??= this.open().catch((error: unknown) => {
      this.connection = undefined;
      throw error;
    });
    return this.connection;
  }

  private async open(): Promise<{ socket: Socket; token: string }> {
    const endpoint = await locateBridge();
    const socket = await openSocket(endpoint);
    createInterface({ input: socket })
      .on('line', (line) => this.receive(line))
      .on('error', () => socket.destroy());
    socket.on('close', () => this.disconnect());
    return { socket, token: endpoint.token };
  }

  private receive(line: string): void {
    const { id, result } = ipcResponseSchema.parse(JSON.parse(line));
    this.pending.settle(id, result);
  }

  private disconnect(): void {
    this.connection = undefined;
    const { code, message } = new IrtiqaError('BRIDGE_DISCONNECTED');
    for (const id of this.activeCalls) {
      this.pending.settle(id, { ok: false, error: { code, message } });
    }
  }
}

function openSocket({ socketPath }: BridgeEndpoint): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connect(socketPath);
    socket.once('connect', () => resolve(socket));
    socket.on('error', () => reject(new IrtiqaError('BRIDGE_DISCONNECTED')));
  });
}

function send(socket: Socket, request: IpcRequest): void {
  socket.write(`${JSON.stringify(request)}\n`);
}
