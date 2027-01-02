import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ExtensionGateway } from '../../core/extension-gateway';
import { ErrorNotice } from '../../shared/error-notice';
import { Icon } from '../../shared/icon';
import { Logo } from '../../shared/logo';
import { ConversationHistory } from './conversation-history';
import { ConversationStore } from './conversation-store';

@Component({
  selector: 'irtiqa-empty-state',
  imports: [ErrorNotice, Icon, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (gateway.connection().error; as error) {
      <irtiqa-error-notice [error]="error">
        <button class="button" type="button" (click)="gateway.dispatch({ type: 'reconnect' })">
          Retry
        </button>
      </irtiqa-error-notice>
    } @else {
      <irtiqa-logo [size]="44" />
      <h1>What should we do on this page?</h1>
      <p>Ask a question, or select an element and describe the change you want.</p>
      @if (canSuggest()) {
        <ul>
          @for (suggestion of suggestions; track suggestion) {
            <li>
              <button type="button" (click)="conversation.send(suggestion)">{{ suggestion }}</button>
            </li>
          }
        </ul>
      }
    }
    @if (history.saved().length) {
      <h2>Recent chats</h2>
      <ul class="recent">
        @for (saved of history.saved(); track saved.sessionId) {
          <li>
            <button type="button" (click)="conversation.open(saved)">
              <span>{{ saved.title }}</span>
              <small>{{ saved.project?.name ?? 'No project' }}</small>
            </button>
            <button
              type="button"
              class="icon-button"
              aria-label="Delete chat"
              title="Delete chat"
              (click)="history.remove(saved.sessionId)"
            >
              <irtiqa-icon name="close" [size]="14" />
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      flex-direction: column;
      justify-content: safe center;
      padding: 24px 20px;
      overflow-y: auto;
    }
    .button {
      margin-top: 10px;
    }
    h1 {
      margin: 16px 0 4px;
      font-size: 19px;
      font-weight: 650;
      line-height: 1.3;
    }
    p {
      margin: 0;
      color: var(--text-muted);
    }
    ul {
      margin: 20px 0 0;
      padding: 0;
      border-top: 1px solid var(--border);
      list-style: none;
    }
    h2 {
      margin: 26px 0 0;
      font-size: 13px;
      font-weight: 650;
    }
    .recent {
      margin-top: 8px;
    }
    .recent li {
      display: flex;
      align-items: center;
      border-bottom: 1px solid var(--border);
    }
    .recent li button:first-child {
      flex: 1;
      min-width: 0;
      padding: 8px 2px;
      border-bottom: 0;
    }
    .recent span,
    small {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    small {
      color: var(--text-muted);
      font-size: 12px;
    }
    li button:not(.icon-button) {
      width: 100%;
      padding: 11px 2px;
      border: 0;
      border-bottom: 1px solid var(--border);
      background: none;
      text-align: left;
      transition: color 120ms;
    }
    li button:not(.icon-button):hover {
      color: var(--primary);
    }
  `,
})
export class EmptyState {
  protected readonly gateway = inject(ExtensionGateway);
  protected readonly conversation = inject(ConversationStore);
  protected readonly history = inject(ConversationHistory);
  protected readonly suggestions = [
    'Summarize this page',
    'List the actions I can take here',
    'Scroll to the bottom of the page',
  ];
  protected readonly canSuggest = computed(
    () => this.conversation.canSend() && this.gateway.page().access === 'allowed',
  );
}
