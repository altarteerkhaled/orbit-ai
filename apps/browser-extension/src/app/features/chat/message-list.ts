import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
} from '@angular/core';
import { ErrorNotice } from '../../shared/error-notice';
import { Logo } from '../../shared/logo';
import { SecurityWarning } from '../../shared/security-warning';
import { MarkdownPipe } from '../../shared/markdown.pipe';
import { ActivityRow } from '../automation/activity-row';
import { ApprovalCard } from '../automation/approval-card';
import { NoteList } from '../inspector/note-list';
import { ConversationStore } from './conversation-store';

@Component({
  selector: 'irtiqa-message-list',
  imports: [
    ActivityRow,
    ApprovalCard,
    ErrorNotice,
    Logo,
    MarkdownPipe,
    NoteList,
    SecurityWarning,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'log', 'aria-label': 'Conversation' },
  templateUrl: './message-list.html',
  styleUrl: './message-list.css',
})
export class MessageList {
  protected readonly conversation = inject(ConversationStore);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterRenderEffect(() => {
      this.conversation.items();
      host.scrollTo({ top: host.scrollHeight });
    });
  }
}
