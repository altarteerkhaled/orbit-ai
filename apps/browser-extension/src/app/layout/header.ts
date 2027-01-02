import { ChangeDetectionStrategy, Component, computed, inject, model } from '@angular/core';
import { defaultConfiguration } from '@irtiqa/configuration';
import { ExtensionGateway } from '../core/extension-gateway';
import { ConversationStore } from '../features/chat/conversation-store';
import { ConnectionBadge } from '../features/connection/connection-badge';
import { Icon } from '../shared/icon';
import { Logo } from '../shared/logo';

@Component({
  selector: 'irtiqa-header',
  imports: [ConnectionBadge, Icon, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <irtiqa-logo [size]="32" />
    <div class="identity">
      <strong>{{ name() }}</strong>
      <irtiqa-connection-badge />
    </div>
    @if (settingsOpen()) {
      <button
        type="button"
        class="icon-button"
        aria-label="Back to conversation"
        title="Back to conversation"
        (click)="settingsOpen.set(false)"
      >
        <irtiqa-icon name="back" />
      </button>
    } @else {
      <button
        type="button"
        class="icon-button"
        aria-label="New conversation"
        title="New conversation"
        (click)="conversation.startNew()"
      >
        <irtiqa-icon name="compose" />
      </button>
      <button
        type="button"
        class="icon-button"
        aria-label="Settings"
        title="Settings"
        (click)="settingsOpen.set(true)"
      >
        <irtiqa-icon name="settings" />
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 12px 12px 12px 16px;
      border-bottom: 1px solid var(--border);
    }
    .identity {
      display: grid;
      flex: 1;
      min-width: 0;
      margin-left: 8px;
      line-height: 1.3;
    }
    strong {
      overflow: hidden;
      font-size: 15px;
      font-weight: 650;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class Header {
  readonly settingsOpen = model.required<boolean>();
  protected readonly conversation = inject(ConversationStore);
  private readonly gateway = inject(ExtensionGateway);
  protected readonly name = computed(
    () => (this.gateway.connection().policy ?? defaultConfiguration).application.name,
  );
}
