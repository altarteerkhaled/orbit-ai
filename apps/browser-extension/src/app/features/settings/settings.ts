import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import type { FeatureName, UserPreferences } from '@irtiqa/configuration';
import { ExtensionGateway } from '../../core/extension-gateway';
import { PreferencesStore } from '../../core/preferences-store';
import { ErrorNotice } from '../../shared/error-notice';
import { Icon } from '../../shared/icon';
import { ConnectionBadge } from '../connection/connection-badge';

const featureLabels: Record<FeatureName, string> = {
  chat: 'AI chat',
  elementInspector: 'Element selection',
  browserAutomation: 'Browser automation',
  sourceCodeAccess: 'Read project source code',
  sourceCodeEditing: 'Edit project source code',
};

@Component({
  selector: 'irtiqa-settings',
  imports: [ConnectionBadge, ErrorNotice, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings {
  protected readonly gateway = inject(ExtensionGateway);
  protected readonly store = inject(PreferencesStore);
  protected readonly policy = computed(() => this.gateway.connection().policy);
  protected readonly themes = ['light', 'dark', 'system'] as const;
  protected readonly theme = computed(
    () => this.store.preferences().theme ?? this.policy()?.application.theme ?? 'light',
  );

  protected readonly policyOrigin = computed(() => {
    const { policySource, managedByBrowser } = this.gateway.connection();
    if (policySource === 'administrator') {
      return managedByBrowser ? 'Bridge and Chrome policy' : 'Bridge policy';
    }
    return managedByBrowser ? 'Chrome policy and development file' : 'Development file';
  });

  protected readonly features = computed(() => {
    const { companyFeatures, policy } = this.gateway.connection();
    return (Object.keys(featureLabels) as FeatureName[]).map((name) => ({
      name,
      label: featureLabels[name],
      permitted: companyFeatures?.[name] === true,
      enabled: policy?.features[name] === true,
    }));
  });

  protected readonly automation = computed(() => {
    const policy = this.policy();
    if (!policy) {
      return [];
    }
    const { browser, approvals } = policy;
    return [
      { label: 'Read pages', allowed: browser.allowPageReading, approval: undefined },
      { label: 'Scroll', allowed: browser.allowScroll, approval: undefined },
      { label: 'Click', allowed: browser.allowClick, approval: approvals.browserClick },
      { label: 'Submit forms', allowed: browser.allowClick, approval: approvals.formSubmission },
      { label: 'Enter text', allowed: browser.allowTextInput, approval: approvals.browserTextInput },
      { label: 'Navigate', allowed: browser.allowNavigation, approval: approvals.browserNavigation },
    ].map(({ label, allowed, approval }) => ({
      label,
      status: !allowed ? 'Blocked' : approval === 'required' ? 'Ask every time' : 'Allowed',
    }));
  });

  protected setTheme(theme: UserPreferences['theme']): void {
    this.store.setTheme(theme);
  }

  protected toggleFeature(feature: FeatureName, event: Event): void {
    this.store.setFeature(feature, (event.target as HTMLInputElement).checked);
  }
}
