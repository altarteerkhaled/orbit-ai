import type {
  Query,
  SDKAssistantMessageError,
  SDKMessage,
  SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { IrtiqaError } from '@irtiqa/shared-types';
import type { ClaudeConversation } from './claude-client';
import { PromptQueue } from './prompt-queue';

const INTERRUPT_GRACE_MS = 5_000;

export class AgentSdkConversation implements ClaudeConversation {
  closed = false;
  private readonly prompts = new PromptQueue<SDKUserMessage>();
  private readonly query: Query;

  constructor(start: (prompts: AsyncIterable<SDKUserMessage>) => Query) {
    this.query = start(this.prompts);
  }

  async send(prompt: string, signal: AbortSignal, onText: (text: string) => void): Promise<void> {
    let graceTimer: NodeJS.Timeout | undefined;
    const interrupt = () => {
      graceTimer = setTimeout(() => this.close(), INTERRUPT_GRACE_MS);
      this.query.interrupt().catch(() => this.close());
    };
    signal.addEventListener('abort', interrupt, { once: true });
    this.prompts.push({
      type: 'user',
      message: { role: 'user', content: prompt },
      parent_tool_use_id: null,
    });

    try {
      await this.readTurn(onText);
    } catch (error) {
      if (error instanceof IrtiqaError) {
        throw error;
      }
      this.close();
      throw new IrtiqaError('CLAUDE_FAILED');
    } finally {
      clearTimeout(graceTimer);
      signal.removeEventListener('abort', interrupt);
    }
  }

  close(): void {
    this.closed = true;
    this.prompts.close();
    this.query.close();
  }

  private async readTurn(onText: (text: string) => void): Promise<void> {
    let failure: IrtiqaError | undefined;
    while (true) {
      const { value: message, done } = await this.query.next();
      if (done) {
        this.closed = true;
        throw new IrtiqaError('CLAUDE_FAILED');
      }
      const text = streamedText(message);
      if (text) {
        onText(text);
      }
      if (message.type === 'assistant' && message.error) {
        failure = toIrtiqaError(message.error);
      }
      if (message.type === 'result') {
        if (failure || message.is_error) {
          throw failure ?? new IrtiqaError('CLAUDE_FAILED');
        }
        return;
      }
    }
  }
}

function streamedText(message: SDKMessage): string | undefined {
  if (message.type !== 'stream_event' || message.parent_tool_use_id) {
    return undefined;
  }
  const { event } = message;
  if (event.type === 'content_block_start' && event.content_block.type === 'text') {
    return '\n\n';
  }
  return event.type === 'content_block_delta' && event.delta.type === 'text_delta'
    ? event.delta.text
    : undefined;
}

function toIrtiqaError(error: SDKAssistantMessageError): IrtiqaError {
  if (error === 'authentication_failed' || error === 'oauth_org_not_allowed') {
    return new IrtiqaError('CLAUDE_NOT_AUTHENTICATED');
  }
  if (error === 'rate_limit' || error === 'overloaded' || error === 'billing_error') {
    return new IrtiqaError('CLAUDE_FAILED', 'Claude is at its usage limit or temporarily busy.');
  }
  return new IrtiqaError('CLAUDE_FAILED');
}
