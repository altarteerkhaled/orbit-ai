import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ExtensionGateway } from '../../core/extension-gateway';
import { ErrorNotice } from '../../shared/error-notice';
import { Icon } from '../../shared/icon';
import { NoteList } from '../inspector/note-list';
import { NotesStore } from '../inspector/notes-store';
import { ConversationStore } from './conversation-store';

const NOTES_ONLY_MESSAGE = 'Apply my notes.';

@Component({
  selector: 'irtiqa-composer',
  imports: [ErrorNotice, Icon, NoteList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'cancelInspection()' },
  templateUrl: './composer.html',
  styleUrl: './composer.css',
})
export class Composer {
  protected readonly gateway = inject(ExtensionGateway);
  protected readonly conversation = inject(ConversationStore);
  protected readonly notebook = inject(NotesStore);
  protected readonly draft = signal('');
  protected readonly canSubmit = computed(
    () =>
      this.conversation.canSend() && (this.draft().trim().length > 0 || this.notebook.hasNote()),
  );
  protected readonly inspectorEnabled = computed(
    () => this.gateway.connection().policy?.features.elementInspector === true,
  );
  protected readonly canInspect = computed(
    () => this.inspectorEnabled() && this.gateway.page().access === 'allowed' && !this.notebook.isFull(),
  );

  protected updateDraft(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  protected submitOnEnter(event: Event): void {
    const { shiftKey, isComposing } = event as KeyboardEvent;
    if (!shiftKey && !isComposing) {
      event.preventDefault();
      this.submit();
    }
  }

  protected submit(): void {
    if (this.canSubmit()) {
      this.cancelInspection();
      this.conversation.send(
        this.draft().trim() || NOTES_ONLY_MESSAGE,
        this.notebook.takeAll(),
      );
      this.draft.set('');
    }
  }

  protected toggleInspection(): void {
    if (this.gateway.inspecting()) {
      this.cancelInspection();
    } else {
      this.gateway.startInspection();
    }
  }

  protected cancelInspection(): void {
    if (this.gateway.inspecting()) {
      this.gateway.dispatch({ type: 'stopInspection' });
    }
  }
}
