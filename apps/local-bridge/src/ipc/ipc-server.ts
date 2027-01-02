import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server, type Socket } from 'node:net';
import {
  type BridgeEndpoint,
  type IpcResponse,
  ipcRequestSchema,
  MAX_IPC_LINE_LENGTH,
} from '@irtiqa/messaging-protocol';
import { captureResult } from '@irtiqa/shared-types';
import {
  bridgeSocketPath,
  endpointFile,
  isWindows,
  runtimeDirectory,
} from '@irtiqa/shared-types/node';

export interface ToolCall {
  token: string;
  connectionId: string;
  tool: string;
  input: unknown;
  signal: AbortSignal;
}

type HandleToolCall = (call: ToolCall) => Promise<unknown>;

export class IpcServer {
  readonly socketPath = bridgeSocketPath();
  private readonly server: Server;
  private readonly sockets = new Set<Socket>();

  constructor(
    private readonly handle: HandleToolCall,
    private readonly onDisconnect: (connectionId: string) => void,
  ) {
    this.server = createServer((socket) => this.accept(socket));
  }

  async start(): Promise<void> {
    await mkdir(runtimeDirectory(), { recursive: true, mode: 0o700 });
    await chmod(runtimeDirectory(), 0o700);
    await this.removeSocketFile();
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.socketPath, resolve);
    });
    if (!isWindows) {
      await chmod(this.socketPath, 0o600);
    }
  }

  async publishEndpoint(token: string): Promise<void> {
    const endpoint: BridgeEndpoint = { socketPath: this.socketPath, token };
    await rm(endpointFile(), { force: true });
    await writeFile(endpointFile(), JSON.stringify(endpoint), { mode: 0o600 });
  }

  async stop(): Promise<void> {
    for (const socket of this.sockets) {
      socket.destroy();
    }
    this.server.close();
    await this.removeSocketFile();
    const published = await readFile(endpointFile(), 'utf8').catch(() => '');
    if (published.includes(JSON.stringify(this.socketPath))) {
      await rm(endpointFile(), { force: true });
    }
  }

  /** Windows named pipes are not files and disappear with the process. */
  private async removeSocketFile(): Promise<void> {
    if (!isWindows) {
      await rm(this.socketPath, { force: true });
    }
  }

  private accept(socket: Socket): void {
    const connectionId = crypto.randomUUID();
    const calls = new Map<string, AbortController>();
    let buffer = '';

    this.sockets.add(socket);
    socket.setEncoding('utf8');
    socket.on('data', (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      if (buffer.length > MAX_IPC_LINE_LENGTH) {
        socket.destroy();
        return;
      }
      for (const line of lines) {
        this.receive(socket, connectionId, calls, line);
      }
    });
    socket.on('error', () => socket.destroy());
    socket.on('close', () => {
      this.sockets.delete(socket);
      for (const call of calls.values()) {
        call.abort();
      }
      this.onDisconnect(connectionId);
    });
  }

  private receive(
    socket: Socket,
    connectionId: string,
    calls: Map<string, AbortController>,
    line: string,
  ): void {
    const request = parseRequest(line);
    if (!request) {
      socket.destroy();
      return;
    }
    if (request.type === 'cancel') {
      calls.get(request.id)?.abort();
      return;
    }
    const { id, token, tool, input } = request;
    const controller = new AbortController();
    calls.set(id, controller);
    void captureResult(() =>
      this.handle({ token, connectionId, tool, input, signal: controller.signal }),
    ).then((result) => {
      calls.delete(id);
      const response: IpcResponse = { id, result };
      if (socket.writable) {
        socket.write(`${JSON.stringify(response)}\n`);
      }
    });
  }
}

function parseRequest(line: string) {
  try {
    return ipcRequestSchema.parse(JSON.parse(line));
  } catch {
    return undefined;
  }
}
