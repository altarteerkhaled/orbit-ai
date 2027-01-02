import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { isProjectAllowed, matchesOriginPattern } from '@irtiqa/configuration';
import type { Project } from '@irtiqa/messaging-protocol';
import { ExtensionGateway } from '../../core/extension-gateway';
import { PreferencesStore } from '../../core/preferences-store';

@Injectable({ providedIn: 'root' })
export class ProjectStore {
  private readonly gateway = inject(ExtensionGateway);
  private readonly preferences = inject(PreferencesStore);
  private readonly listed = signal<Project[]>([]);
  private readonly policy = computed(() => this.gateway.connection().policy);
  private readonly connected = computed(() => this.gateway.connection().state === 'connected');
  private readonly origin = computed(() => {
    const { url } = this.gateway.page();
    return url ? new URL(url).origin : '';
  });

  readonly options = computed(() => {
    const policy = this.policy();
    return policy?.features.sourceCodeAccess
      ? this.listed().filter(({ directory }) => isProjectAllowed(policy, directory))
      : [];
  });

  readonly preferred = computed(() => {
    const origin = this.origin();
    const directory =
      this.preferences.preferences().projectDirectories[origin] ??
      this.policy()?.claude.projects.find(
        (project) => origin && matchesOriginPattern(origin, project.origin),
      )?.directory;
    return directory ? this.find(directory) : undefined;
  });

  constructor() {
    this.gateway.onBridgeMessage((message) => {
      if (message.type === 'PROJECT_LIST') {
        this.listed.set(message.payload.projects);
      }
    });
    effect(() => {
      if (this.connected()) {
        this.refresh();
      }
    });
  }

  find(directory: string): Project | undefined {
    return this.options().find((project) => project.directory === directory);
  }

  prefer(directory: string): void {
    this.preferences.setProjectDirectory(this.origin(), directory);
  }

  refresh(): void {
    this.gateway.dispatch({ type: 'send', message: { type: 'PROJECT_LIST_REQUEST', payload: {} } });
  }
}
