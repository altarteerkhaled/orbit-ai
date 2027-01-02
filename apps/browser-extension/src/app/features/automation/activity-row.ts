import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../shared/icon';
import type { Activity } from '../chat/conversation-items';

const statusLabels: Record<Activity['status'], string> = {
  running: 'Running',
  awaitingApproval: 'Waiting for approval',
  succeeded: 'Done',
  failed: 'Not completed',
};

@Component({
  selector: 'irtiqa-activity-row',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-status]': 'activity().status' },
  template: `
    @switch (activity().status) {
      @case ('succeeded') {
        <irtiqa-icon name="check" [size]="15" />
      }
      @case ('failed') {
        <irtiqa-icon name="close" [size]="15" />
      }
      @case ('awaitingApproval') {
        <irtiqa-icon name="shield" [size]="15" />
      }
      @default {
        <span class="spinner"></span>
      }
    }
    <div>
      <span class="summary">{{ activity().summary }}</span>
      <span class="status">{{ activity().error?.message ?? labels[activity().status] }}</span>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: 15px minmax(0, 1fr);
      gap: 10px;
      margin-left: 32px;
      padding: 8px 10px;
      border-radius: var(--radius-small);
      background: var(--surface-muted);
      font-size: 13px;
    }
    irtiqa-icon,
    .spinner {
      margin-top: 3px;
    }
    :host([data-status='succeeded']) irtiqa-icon {
      color: var(--success);
    }
    :host([data-status='failed']) irtiqa-icon {
      color: var(--primary);
    }
    :host([data-status='awaitingApproval']) irtiqa-icon {
      color: var(--warning);
    }
    .summary {
      display: block;
      overflow-wrap: anywhere;
    }
    .status {
      color: var(--text-muted);
      font-size: 12px;
    }
    .spinner {
      width: 13px;
      height: 13px;
      border: 2px solid var(--border);
      border-top-color: var(--primary);
      border-radius: 50%;
      animation: spin 800ms linear infinite;
    }
    @keyframes spin {
      to {
        transform: rotate(1turn);
      }
    }
  `,
})
export class ActivityRow {
  readonly activity = input.required<Activity>();
  protected readonly labels = statusLabels;
}
