import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import type { ConnectionState } from '@irtiqa/shared-types';
import { ExtensionGateway } from '../../core/extension-gateway';

const labels: Record<ConnectionState, string> = {
  connected: 'Connected',
  connecting: 'Connecting',
  disconnected: 'Disconnected',
  claudeUnavailable: 'Claude unavailable',
  restricted: 'Configuration restricted',
  error: 'Error',
};

@Component({
  selector: 'irtiqa-connection-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status', '[attr.data-state]': 'state()' },
  template: `{{ label() }}`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--text-muted);
      font-size: 12px;
      white-space: nowrap;
    }
    :host::before {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--primary);
      content: '';
    }
    :host([data-state='connected'])::before {
      background: var(--success);
    }
    :host([data-state='connecting'])::before {
      background: var(--warning);
      animation: blink 1s infinite alternate;
    }
    @keyframes blink {
      to {
        opacity: 0.3;
      }
    }
  `,
})
export class ConnectionBadge {
  private readonly gateway = inject(ExtensionGateway);
  protected readonly state = computed(() => this.gateway.connection().state);
  protected readonly label = computed(() => labels[this.state()]);
}
