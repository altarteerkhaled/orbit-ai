import type { ElementNote, MessageOf } from '@irtiqa/messaging-protocol';
import type { ErrorDetails } from '@irtiqa/shared-types';

export type ApprovalState = 'pending' | 'approved' | 'rejected' | 'expired';
export type Activity = MessageOf<'ACTIVITY_UPDATE'>['payload'];

export type ConversationItem =
  | { kind: 'user'; id: string; text: string; notes?: ElementNote[] }
  | { kind: 'assistant'; id: string; text: string }
  | { kind: 'activity'; id: string; taskId: string; activity: Activity }
  | {
      kind: 'approval';
      id: string;
      approval: MessageOf<'APPROVAL_REQUIRED'>;
      state: ApprovalState;
    }
  | { kind: 'warning'; id: string; excerpt: string }
  | { kind: 'error'; id: string; error: ErrorDetails }
  | { kind: 'note'; id: string; text: string };

export type ItemOf<K extends ConversationItem['kind']> = Extract<ConversationItem, { kind: K }>;
