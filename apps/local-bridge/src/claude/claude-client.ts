import type { AuthenticationMethod } from '@irtiqa/configuration';
import type { Project } from '@irtiqa/messaging-protocol';
import type { Task } from '../sessions/task-registry';

export interface ConversationOptions {
  sessionId: string;
  resume: boolean;
  persist: boolean;
  project?: Project;
  bridgeSocket: string;
  bridgeToken: string;
  currentTask: () => Task | undefined;
}

export interface ClaudeConversation {
  readonly closed: boolean;
  send(prompt: string, signal: AbortSignal, onText: (text: string) => void): Promise<void>;
  close(): void;
}

export interface ClaudeClient {
  detectAuthentication(): Promise<AuthenticationMethod>;
  startConversation(options: ConversationOptions): ClaudeConversation;
  deleteConversation(sessionId: string, projectDirectory?: string): Promise<void>;
}
