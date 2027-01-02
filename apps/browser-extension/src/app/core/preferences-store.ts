import { Injectable, signal } from '@angular/core';
import { type FeatureName, type UserPreferences, userPreferencesSchema } from '@irtiqa/configuration';
import { PREFERENCES_KEY } from '../../contracts/panel-protocol';

@Injectable({ providedIn: 'root' })
export class PreferencesStore {
  private readonly state = signal<UserPreferences>(userPreferencesSchema.parse({}));
  readonly preferences = this.state.asReadonly();

  constructor() {
    void this.load();
  }

  setTheme(theme: UserPreferences['theme']): void {
    this.update({ theme });
  }

  setFeature(feature: FeatureName, enabled: boolean): void {
    const others = this.state().disabledFeatures.filter((name) => name !== feature);
    this.update({ disabledFeatures: enabled ? others : [...others, feature] });
  }

  setProjectDirectory(origin: string, directory: string): void {
    this.update({
      projectDirectories: { ...this.state().projectDirectories, [origin]: directory },
    });
  }

  private async load(): Promise<void> {
    const stored = await chrome.storage.local.get(PREFERENCES_KEY);
    const parsed = userPreferencesSchema.safeParse(stored[PREFERENCES_KEY] ?? {});
    if (parsed.success) {
      this.state.set(parsed.data);
    }
  }

  private update(changes: Partial<UserPreferences>): void {
    this.state.update((current) => ({ ...current, ...changes }));
    void chrome.storage.local.set({ [PREFERENCES_KEY]: this.state() });
  }
}
