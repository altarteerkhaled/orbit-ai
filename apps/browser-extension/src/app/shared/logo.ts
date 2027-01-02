import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'irtiqa-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 32 32" aria-hidden="true" [attr.width]="size()" [attr.height]="size()">
      <rect width="32" height="32" rx="8" fill="var(--primary)" />
      <rect x="5.5" y="21" width="6" height="5.5" rx="1" fill="#fff" />
      <rect x="13" y="16.5" width="6" height="10" rx="1" fill="#fff" />
      <rect x="20.5" y="12" width="6" height="14.5" rx="1" fill="#fff" />
      <path transform="translate(11 9.5) rotate(-32) scale(0.085)" d="M74,0 C74,-8 60,-11 46,-11 L20,-11 L-14,-60 L-30,-60 L-12,-11 L-44,-9 L-58,-27 L-70,-27 L-62,0 L-70,27 L-58,27 L-44,9 L-12,11 L-30,60 L-14,60 L20,11 L46,11 C60,11 74,8 74,0 Z" fill="#fff" />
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
