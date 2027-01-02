import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
} from '@angular/core';
import { Icon } from '../../shared/icon';
import type { ItemOf } from '../chat/conversation-items';

const headings = {
  browserAction: 'Claude wants to perform a browser action',
  sourceCodeChange: 'Claude wants to change your source code',
  terminalSession: 'A terminal session wants to use this browser',
};

const outcomes = { approved: 'Approved', rejected: 'Rejected', expired: 'Expired' };

@Component({
  selector: 'irtiqa-approval-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <irtiqa-icon name="shield" />
      <strong>{{ heading() }}</strong>
    </header>
    <dl>
      <dt>Action</dt>
      <dd>{{ request().action }}</dd>
      <dt>Target</dt>
      <dd>{{ request().target }}</dd>
      @if (request().website; as website) {
        <dt>Website</dt>
        <dd>{{ website }}</dd>
      }
    </dl>
    @if (request().detail; as detail) {
      <pre>{{ detail }}</pre>
    }
    @if (item().state === 'pending') {
      <footer>
        <button type="button" class="button primary" (click)="answered.emit(true)">Approve</button>
        <button type="button" class="button" (click)="answered.emit(false)">Reject</button>
      </footer>
    } @else {
      <p>{{ outcome() }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 14px;
      border: 1px solid var(--primary);
      border-radius: var(--radius);
      background: var(--surface);
    }
    header {
      display: flex;
      gap: 8px;
      color: var(--primary);
    }
    strong {
      color: var(--text);
      font-weight: 650;
    }
    dl {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 4px 14px;
      margin: 10px 0 0;
      font-size: 13px;
    }
    dt {
      color: var(--text-muted);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    pre {
      max-height: 180px;
      margin: 10px 0 0;
      padding: 8px 10px;
      overflow: auto;
      border-radius: var(--radius-small);
      background: var(--surface-muted);
      font: 12px/1.5 ui-monospace, 'JetBrains Mono', monospace;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    footer {
      display: flex;
      gap: 8px;
      margin-top: 14px;
    }
    footer .button {
      flex: 1;
    }
    p {
      margin: 10px 0 0;
      color: var(--text-muted);
      font-size: 13px;
      font-weight: 600;
    }
  `,
})
export class ApprovalCard {
  readonly item = input.required<ItemOf<'approval'>>();
  readonly answered = output<boolean>();
  readonly expired = output();

  protected readonly request = computed(() => this.item().approval.payload);
  protected readonly heading = computed(() => headings[this.request().kind]);
  protected readonly outcome = computed(() => {
    const { state } = this.item();
    return state === 'pending' ? '' : outcomes[state];
  });

  constructor() {
    effect((onCleanup) => {
      if (this.item().state === 'pending') {
        const remaining = Math.max(0, this.request().expiresAt - Date.now());
        const timer = setTimeout(() => this.expired.emit(), remaining);
        onCleanup(() => clearTimeout(timer));
      }
    });
  }
}
