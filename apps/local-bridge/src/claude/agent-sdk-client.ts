import { access, constants } from 'node:fs/promises';
import { homedir } from 'node:os';
import {
  type AccountInfo,
  deleteSession,
  type HookCallback,
  type Options,
  query,
  type SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import type { AuthenticationMethod } from '@irtiqa/configuration';
import { browserToolNames } from '@irtiqa/messaging-protocol';
import { isToolEnabled } from '@irtiqa/policy-engine';
import { IrtiqaError } from '@irtiqa/shared-types';
import type { PolicyStore } from '../configuration/policy-store';
import { AgentSdkConversation } from './agent-sdk-conversation';
import type { ClaudeClient, ClaudeConversation, ConversationOptions } from './claude-client';
import type { SourceCodeGuard } from './source-code-guard';
import { systemInstructions } from './system-instructions';

const AUTHENTICATION_TIMEOUT_MS = 20_000;
const MCP_CALL_TIMEOUT_MS = 15 * 60_000;
const MCP_SERVER_NAME = 'irtiqa-browser';
const SENSITIVE_FILE_RULES = [
  'Read(**/.env)',
  'Read(**/.env.*)',
  'Read(**/*.pem)',
  'Read(**/*.key)',
];

export interface ClaudeRuntime {
  claudeExecutable: string;
  mcpServerScript: string;
}

export class AgentSdkClient implements ClaudeClient {
  constructor(
    private readonly runtime: ClaudeRuntime,
    private readonly policy: PolicyStore,
    private readonly sourceCode: SourceCodeGuard,
  ) {}

  async detectAuthentication(): Promise<AuthenticationMethod> {
    await this.assertInstalled();
    const probe = query({
      prompt: idlePrompt(),
      options: { ...this.isolatedOptions(), tools: [], persistSession: false },
    });
    const timer = setTimeout(() => probe.close(), AUTHENTICATION_TIMEOUT_MS);
    try {
      return classifyAuthentication(await probe.accountInfo());
    } catch (error) {
      throw error instanceof IrtiqaError ? error : new IrtiqaError('CLAUDE_FAILED');
    } finally {
      clearTimeout(timer);
      probe.close();
    }
  }

  startConversation(options: ConversationOptions): ClaudeConversation {
    return new AgentSdkConversation((prompt) =>
      query({ prompt, options: this.conversationOptions(options) }),
    );
  }

  async deleteConversation(sessionId: string, projectDirectory = homedir()): Promise<void> {
    await deleteSession(sessionId, { dir: projectDirectory }).catch(() => undefined);
  }

  private conversationOptions(conversation: ConversationOptions): Options {
    const { project, sessionId } = conversation;
    const policy = this.policy.current;
    const editable = project !== undefined && policy.features.sourceCodeEditing;
    const guard: HookCallback = async (input) =>
      input.hook_event_name === 'PreToolUse'
        ? this.sourceCode.inspect(
            input.tool_name,
            input.tool_input,
            input.tool_use_id,
            conversation,
          )
        : {};
    const reportCompletion: HookCallback = async (input) => {
      if (input.hook_event_name === 'PostToolUse') {
        this.sourceCode.complete(input.tool_use_id, 'succeeded');
      }
      if (input.hook_event_name === 'PostToolUseFailure') {
        this.sourceCode.complete(input.tool_use_id, 'failed');
      }
      return {};
    };

    return {
      ...this.isolatedOptions(),
      ...(conversation.resume ? { resume: sessionId } : { sessionId }),
      cwd: project?.directory ?? homedir(),
      persistSession: conversation.persist,
      includePartialMessages: true,
      systemPrompt: {
        type: 'preset',
        preset: 'claude_code',
        append: systemInstructions(policy, project),
      },
      tools: [
        ...(project ? ['Read', 'Grep', 'Glob'] : []),
        ...(editable ? ['Edit', 'Write'] : []),
      ],
      disallowedTools: SENSITIVE_FILE_RULES,
      allowedTools: browserToolNames
        .filter((tool) => isToolEnabled(policy, tool))
        .map((tool) => `mcp__${MCP_SERVER_NAME}__${tool}`),
      mcpServers: {
        [MCP_SERVER_NAME]: {
          type: 'stdio',
          command: process.execPath,
          args: [this.runtime.mcpServerScript],
          env: {
            IRTIQA_BRIDGE_SOCKET: conversation.bridgeSocket,
            IRTIQA_BRIDGE_TOKEN: conversation.bridgeToken,
          },
          timeout: MCP_CALL_TIMEOUT_MS,
          alwaysLoad: true,
        },
      },
      hooks: {
        PreToolUse: [{ hooks: [guard], timeout: policy.claude.approvalTimeoutSeconds + 5 }],
        PostToolUse: [{ hooks: [reportCompletion] }],
        PostToolUseFailure: [{ hooks: [reportCompletion] }],
      },
      canUseTool: async () => ({
        behavior: 'deny',
        message: 'This operation is not permitted by company policy.',
      }),
    };
  }

  private isolatedOptions(): Options {
    return {
      pathToClaudeCodeExecutable: this.runtime.claudeExecutable,
      settingSources: [],
      strictMcpConfig: true,
      permissionMode: 'default',
    };
  }

  private async assertInstalled(): Promise<void> {
    try {
      await access(this.runtime.claudeExecutable, constants.X_OK);
    } catch {
      throw new IrtiqaError('CLAUDE_NOT_INSTALLED');
    }
  }
}

export function classifyAuthentication(account: AccountInfo): AuthenticationMethod {
  switch (account.apiProvider) {
    case 'bedrock':
    case 'vertex':
    case 'foundry':
    case 'gateway':
      return account.apiProvider;
    case 'firstParty':
    case undefined:
      break;
    default:
      throw new IrtiqaError('CLAUDE_AUTHENTICATION_NOT_APPROVED');
  }
  if (isPresent(account.apiKeySource)) {
    return 'apiKey';
  }
  if (account.subscriptionType || isPresent(account.tokenSource)) {
    return 'claudeSubscription';
  }
  throw new IrtiqaError('CLAUDE_NOT_AUTHENTICATED');
}

function isPresent(source: string | undefined): boolean {
  return source !== undefined && source !== 'none';
}

async function* idlePrompt(): AsyncGenerator<SDKUserMessage> {
  await new Promise(() => undefined);
}
