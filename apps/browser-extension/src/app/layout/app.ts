import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { applyTheme } from '../core/theme';
import { Chat } from '../features/chat/chat';
import { Settings } from '../features/settings/settings';
import { Header } from './header';

@Component({
  selector: 'orbit-root',
  imports: [Chat, Header, Settings],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <orbit-header [(settingsOpen)]="settingsOpen" />
    @if (settingsOpen()) {
      <orbit-settings />
    } @else {
      <orbit-chat />
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
    }
  `,
})
export class App {
  protected readonly settingsOpen = signal(false);

  constructor() {
    applyTheme();
  }
}
