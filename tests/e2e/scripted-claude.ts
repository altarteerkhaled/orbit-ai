import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type {
  ClaudeClient,
  ClaudeConversation,
  ConversationOptions,
} from '../../apps/local-bridge/src/claude/claude-client';

interface Step {
  tool: string;
  input?: Record<string, unknown>;
  find?: string;
}

export class ScriptedClaude implements ClaudeClient {
  constructor(private readonly mcpServerScript: string) {}

  detectAuthentication() {
    return Promise.resolve('apiKey' as const);
  }

  deleteConversation() {
    return Promise.resolve();
  }

  startConversation(options: ConversationOptions): ClaudeConversation {
    return new ScriptedConversation(options, this.mcpServerScript);
  }
}

class ScriptedConversation implements ClaudeConversation {
  closed = false;
  private client?: Promise<Client>;

  constructor(
    private readonly options: ConversationOptions,
    private readonly mcpServerScript: string,
  ) {}

  async send(prompt: string, signal: AbortSignal, onText: (text: string) => void): Promise<void> {
    const instruction = prompt.slice(prompt.lastIndexOf('</browser_context>\n') + 1);
    const script = /\[.*\]\s*$/s.exec(instruction)?.[0];
    if (!script) {
      onText(`Project ${this.options.project?.name ?? 'none'}, received: ${prompt}`);
      return;
    }
    for (const step of JSON.parse(script) as Step[]) {
      signal.throwIfAborted();
      const input = { ...step.input, ...(step.find && { ref: await this.find(step.find, signal) }) };
      onText(`\n\n${step.tool}: ${await this.call(step.tool, input, signal)}`);
    }
    signal.throwIfAborted();
  }

  close(): void {
    this.closed = true;
    void this.client?.then((client) => client.close());
  }

  private async find(query: string, signal: AbortSignal): Promise<string> {
    const output = JSON.parse(await this.call('browser_get_elements', { query }, signal));
    return output.elements?.[0]?.ref ?? 'missing';
  }

  private async call(
    name: string,
    input: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<string> {
    this.client ??= this.connect();
    const client = await this.client;
    const result = await client.callTool({ name, arguments: input }, undefined, { signal });
    return (result.content as { text: string }[])[0]?.text ?? '';
  }

  private async connect(): Promise<Client> {
    const client = new Client({ name: 'scripted-claude', version: '1.0.0' });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [this.mcpServerScript],
        env: {
          IRTIQA_BRIDGE_SOCKET: this.options.bridgeSocket,
          IRTIQA_BRIDGE_TOKEN: this.options.bridgeToken,
        },
      }),
    );
    return client;
  }
}
