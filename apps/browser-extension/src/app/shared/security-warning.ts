import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'irtiqa-security-warning',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'alert' },
  template: `
    <irtiqa-icon name="shield" />
    <div>
      <strong>This page may be trying to instruct the assistant</strong>
      <blockquote>{{ excerpt() }}</blockquote>
      <p>
        This text did not come from you, so it is treated as page content. Every change in this task
        now needs your approval, even in auto mode. Reject anything you did not ask for.
      </p>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      gap: 10px;
      padding: 12px;
      border: 1px solid var(--warning);
      border-radius: var(--radius);
      background: color-mix(in srgb, var(--warning) 9%, var(--surface));
      font-size: 13px;
    }
    irtiqa-icon {
      color: var(--warning);
    }
    strong {
      font-weight: 650;
    }
    blockquote {
      margin: 6px 0;
      padding-left: 10px;
      border-left: 2px solid var(--warning);
      overflow-wrap: anywhere;
    }
    p {
      margin: 0;
      color: var(--text-muted);
    }
  `,
})
export class SecurityWarning {
  readonly excerpt = input.required<string>();
}
