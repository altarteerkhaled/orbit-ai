import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { errorCatalog, type ErrorDetails } from '@irtiqa/shared-types';
import { Icon } from './icon';

@Component({
  selector: 'irtiqa-error-notice',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'alert' },
  template: `
    <irtiqa-icon name="alert" />
    <div>
      <strong>{{ error().message }}</strong>
      <p>{{ recovery() }}</p>
      <ng-content />
    </div>
  `,
  styles: `
    :host {
      display: flex;
      gap: 10px;
      padding: 12px;
      border: 1px solid color-mix(in srgb, var(--primary) 25%, var(--border));
      border-radius: var(--radius);
      background: var(--tint);
      font-size: 13px;
    }
    irtiqa-icon {
      margin-top: 1px;
      color: var(--primary);
    }
    strong {
      font-weight: 600;
    }
    p {
      margin: 2px 0 0;
      color: var(--text-muted);
    }
  `,
})
export class ErrorNotice {
  readonly error = input.required<ErrorDetails>();
  protected readonly recovery = computed(() => errorCatalog[this.error().code].recovery);
}
