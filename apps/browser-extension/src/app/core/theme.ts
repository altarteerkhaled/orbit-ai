import { DOCUMENT, effect, inject } from '@angular/core';
import { defaultConfiguration } from '@irtiqa/configuration';
import { ExtensionGateway } from './extension-gateway';
import { PreferencesStore } from './preferences-store';

export function applyTheme(): void {
  const document = inject(DOCUMENT);
  const { connection } = inject(ExtensionGateway);
  const { preferences } = inject(PreferencesStore);

  effect(() => {
    const { name, primaryColor, accentColor, theme } =
      connection().policy?.application ?? defaultConfiguration.application;
    const selected = preferences().theme ?? theme;
    const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = selected === 'dark' || (selected === 'system' && prefersDark);
    const root = document.documentElement;

    document.title = name;
    root.dataset['theme'] = isDark ? 'dark' : 'light';
    root.style.setProperty('--primary', primaryColor);
    root.style.setProperty('--accent', accentColor);
  });
}
