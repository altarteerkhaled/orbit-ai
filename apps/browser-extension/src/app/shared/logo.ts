import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'orbit-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 32 32" aria-hidden="true" [attr.width]="size()" [attr.height]="size()">
      <rect width="32" height="32" rx="8" fill="var(--primary)" />
      <g fill="none" stroke="#fff" stroke-width="2">
        <ellipse cx="16" cy="16" rx="10.5" ry="4.6" transform="rotate(-35 16 16)" />
      </g>
      <circle cx="16" cy="16" r="3.4" fill="#fff" />
      <circle cx="24" cy="9" r="2.2" fill="#fff" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-grid;
      flex: none;
    }
  `,
})
export class Logo {
  readonly size = input(28);
}
