import defaults from '../../../config/default.config.json';
import { intersectOriginPatterns } from './origin-patterns';
import { isProjectAllowed } from './project-directories';
import {
  type Configuration,
  configurationSchema,
  type FeatureName,
  type ManagedConfiguration,
} from './schema';

export { matchesOriginPattern } from './origin-patterns';

export const defaultConfiguration: Configuration = configurationSchema.parse(defaults);

export function applyManagedConfiguration(
  base: Configuration,
  managed: ManagedConfiguration,
): Configuration {
  return {
    application: { ...base.application, ...managed.application },
    features: { ...base.features, ...managed.features },
    browser: { ...base.browser, ...managed.browser },
    dataCollection: { ...base.dataCollection, ...managed.dataCollection },
    approvals: { ...base.approvals, ...managed.approvals },
    claude: { ...base.claude, ...managed.claude },
    privacy: { ...base.privacy, ...managed.privacy },
  };
}

export function disableFeatures(
  configuration: Configuration,
  disabled: readonly FeatureName[],
): Configuration {
  const features = { ...configuration.features };
  for (const feature of disabled) {
    features[feature] = false;
  }
  return { ...configuration, features };
}

export function mostRestrictive(a: Configuration, b: Configuration): Configuration {
  return {
    application: a.application,
    features: allEnabled(a.features, b.features),
    browser: {
      enabled: a.browser.enabled && b.browser.enabled,
      activeTabOnly: a.browser.activeTabOnly || b.browser.activeTabOnly,
      allowedOrigins: intersectOriginPatterns(a.browser.allowedOrigins, b.browser.allowedOrigins),
      blockedOrigins: [...new Set([...a.browser.blockedOrigins, ...b.browser.blockedOrigins])],
      allowNavigation: a.browser.allowNavigation && b.browser.allowNavigation,
      allowClick: a.browser.allowClick && b.browser.allowClick,
      allowTextInput: a.browser.allowTextInput && b.browser.allowTextInput,
      allowScroll: a.browser.allowScroll && b.browser.allowScroll,
      allowPageReading: a.browser.allowPageReading && b.browser.allowPageReading,
    },
    dataCollection: {
      elementHtml: a.dataCollection.elementHtml && b.dataCollection.elementHtml,
      elementText: a.dataCollection.elementText && b.dataCollection.elementText,
      elementCss: a.dataCollection.elementCss && b.dataCollection.elementCss,
      sensitiveDataRedaction:
        a.dataCollection.sensitiveDataRedaction || b.dataCollection.sensitiveDataRedaction,
    },
    approvals: strictestApprovals(a.approvals, b.approvals),
    claude: {
      allowedAuthentication: common(a.claude.allowedAuthentication, b.claude.allowedAuthentication),
      allowTerminalSessions: a.claude.allowTerminalSessions && b.claude.allowTerminalSessions,
      allowAutoMode: a.claude.allowAutoMode && b.claude.allowAutoMode,
      sessionTimeoutSeconds: Math.min(a.claude.sessionTimeoutSeconds, b.claude.sessionTimeoutSeconds),
      taskTimeoutSeconds: Math.min(a.claude.taskTimeoutSeconds, b.claude.taskTimeoutSeconds),
      actionTimeoutSeconds: Math.min(a.claude.actionTimeoutSeconds, b.claude.actionTimeoutSeconds),
      approvalTimeoutSeconds: Math.min(
        a.claude.approvalTimeoutSeconds,
        b.claude.approvalTimeoutSeconds,
      ),
      maxBrowserActionsPerTask: Math.min(
        a.claude.maxBrowserActionsPerTask,
        b.claude.maxBrowserActionsPerTask,
      ),
      allowedProjectDirectories: [
        ...new Set([
          ...a.claude.allowedProjectDirectories.filter((path) => isProjectAllowed(b, path)),
          ...b.claude.allowedProjectDirectories.filter((path) => isProjectAllowed(a, path)),
        ]),
      ],
      projectRoots: common(a.claude.projectRoots, b.claude.projectRoots),
      projects: a.claude.projects.filter((project) =>
        b.claude.projects.some(
          ({ origin, directory }) => origin === project.origin && directory === project.directory,
        ),
      ),
    },
    privacy: {
      persistConversations: a.privacy.persistConversations && b.privacy.persistConversations,
      maxSavedConversations: Math.min(
        a.privacy.maxSavedConversations,
        b.privacy.maxSavedConversations,
      ),
    },
  };
}

function common<T>(a: readonly T[], b: readonly T[]): T[] {
  return a.filter((value) => b.includes(value));
}

function allEnabled<K extends string>(
  a: Record<K, boolean>,
  b: Record<K, boolean>,
): Record<K, boolean> {
  const keys = Object.keys(a) as K[];
  return Object.fromEntries(keys.map((key) => [key, a[key] && b[key]])) as Record<K, boolean>;
}

function strictestApprovals(
  a: Configuration['approvals'],
  b: Configuration['approvals'],
): Configuration['approvals'] {
  const keys = Object.keys(a) as (keyof Configuration['approvals'])[];
  return Object.fromEntries(
    keys.map((key) => [
      key,
      a[key] === 'required' || b[key] === 'required' ? 'required' : 'notRequired',
    ]),
  ) as Configuration['approvals'];
}
