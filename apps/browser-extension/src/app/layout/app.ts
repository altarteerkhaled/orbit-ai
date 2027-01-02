import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { applyTheme } from '../core/theme';
import { Chat } from '../features/chat/chat';
import { Settings } from '../features/settings/settings';
import { Header } from './header';

@Component({
  selector: 'irtiqa-root',
  imports: [Chat, Header, Settings],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <irtiqa-header [(settingsOpen)]="settingsOpen" />
    @if (settingsOpen()) {
      <irtiqa-settings />
    } @else {
      <irtiqa-chat />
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
