import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PageBar } from '../connection/page-bar';
import { ProjectBar } from '../projects/project-bar';
import { Composer } from './composer';
import { ConversationStore } from './conversation-store';
import { EmptyState } from './empty-state';
import { MessageList } from './message-list';

@Component({
  selector: 'irtiqa-chat',
  imports: [Composer, EmptyState, MessageList, PageBar, ProjectBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <irtiqa-page-bar />
    <irtiqa-project-bar />
    @if (conversation.items().length) {
      <irtiqa-message-list />
    } @else {
      <irtiqa-empty-state />
    }
    <irtiqa-composer />
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
    }
  `,
})
export class Chat {
  protected readonly conversation = inject(ConversationStore);
}
