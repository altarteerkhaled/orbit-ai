import { computed, effect, inject, Injectable, signal } from '@angular/core';
import type { Project } from '@irtiqa/messaging-protocol';
import { ExtensionGateway } from '../../core/extension-gateway';
import type { ConversationItem } from './conversation-items';

const STORAGE_KEY = 'conversations';
const TITLE_LENGTH = 80;

export interface SavedConversation {
  sessionId: string;
  title: string;
  updatedAt: number;
  project?: Project;
  items: ConversationItem[];
}

@Injectable({ providedIn: 'root' })
export class ConversationHistory {
  private readonly gateway = inject(ExtensionGateway);
  private readonly privacy = computed(() => this.gateway.connection().policy?.privacy, {
    equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  private readonly entries = signal<SavedConversation[]>([]);
  private pending: Promise<void> = Promise.resolve();

  readonly saved = this.entries.asReadonly();

  constructor() {
    effect(() => {
      const privacy = this.privacy();
      if (privacy) {
        this.enqueue((conversations) => conversations);
      }
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[STORAGE_KEY]) {
        this.entries.set((changes[STORAGE_KEY].newValue as SavedConversation[]) ?? []);
      }
    });
  }

  save(sessionId: string, items: ConversationItem[], project?: Project): void {
    const first = items.find((item) => item.kind === 'user');
    if (first && this.privacy()?.persistConversations) {
      const conversation: SavedConversation = {
        sessionId,
        title: first.text.slice(0, TITLE_LENGTH),
        updatedAt: Date.now(),
        items: items.map(withoutPendingApproval),
        ...(project && { project }),
      };
      this.enqueue((others) => [
        conversation,
        ...others.filter((other) => other.sessionId !== sessionId),
      ]);
    }
  }

  remove(sessionId: string): void {
    this.enqueue((conversations) =>
      conversations.filter((conversation) => conversation.sessionId !== sessionId),
    );
  }

  private enqueue(change: (conversations: SavedConversation[]) => SavedConversation[]): void {
    this.pending = this.pending.then(() => this.apply(change)).catch(() => undefined);
  }

  private async apply(
    change: (conversations: SavedConversation[]) => SavedConversation[],
  ): Promise<void> {
    const privacy = this.privacy();
    if (!privacy) {
      return;
    }
    const limit = privacy.persistConversations ? privacy.maxSavedConversations : 0;
    const stored = await chrome.storage.local.get<Record<string, SavedConversation[]>>(STORAGE_KEY);
    const current = stored[STORAGE_KEY] ?? [];
    const kept = change(current).slice(0, limit);
    await chrome.storage.local.set({ [STORAGE_KEY]: kept });
    this.entries.set(kept);
    for (const { sessionId, project } of current) {
      if (!kept.some((conversation) => conversation.sessionId === sessionId)) {
        this.gateway.dispatch({
          type: 'send',
          message: {
            type: 'SESSION_DELETE',
            sessionId,
            payload: project ? { projectDirectory: project.directory } : {},
          },
        });
      }
    }
  }
}

function withoutPendingApproval(item: ConversationItem): ConversationItem {
  return item.kind === 'approval' && item.state === 'pending' ? { ...item, state: 'expired' } : item;
}
