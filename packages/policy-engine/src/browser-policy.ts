import {
  type ApprovalName,
  type Configuration,
  type FeatureName,
  matchesOriginPattern,
} from '@irtiqa/configuration';
import type { BrowserAction, BrowserToolName, PageTarget } from '@irtiqa/messaging-protocol';
import { IrtiqaError } from '@irtiqa/shared-types';

type BrowserPermission =
  | 'allowNavigation'
  | 'allowClick'
  | 'allowTextInput'
  | 'allowScroll'
  | 'allowPageReading';

const requiredPermission: Record<BrowserToolName, BrowserPermission | null> = {
  browser_get_active_tab: null,
  browser_get_page_context: 'allowPageReading',
  browser_get_elements: 'allowPageReading',
  browser_get_element: 'allowPageReading',
  browser_click: 'allowClick',
  browser_type: 'allowTextInput',
  browser_scroll: 'allowScroll',
  browser_navigate: 'allowNavigation',
};

export function assertFeature(configuration: Configuration, feature: FeatureName): void {
  if (!configuration.features[feature]) {
    throw new IrtiqaError('FEATURE_DISABLED');
  }
}

export function isOriginAllowed(configuration: Configuration, url: string): boolean {
  if (!configuration.browser.enabled || !URL.canParse(url)) {
    return false;
  }
  const { origin, protocol } = new URL(url);
  if (protocol !== 'http:' && protocol !== 'https:') {
    return false;
  }
  const matches = (pattern: string) => matchesOriginPattern(origin, pattern);
  return (
    configuration.browser.allowedOrigins.some(matches) &&
    !configuration.browser.blockedOrigins.some(matches)
  );
}

export function assertOriginAllowed(configuration: Configuration, url: string): void {
  if (!isOriginAllowed(configuration, url)) {
    throw new IrtiqaError('ORIGIN_NOT_ALLOWED');
  }
}

export function isToolEnabled(configuration: Configuration, tool: BrowserToolName): boolean {
  const permission = requiredPermission[tool];
  return (
    configuration.browser.enabled &&
    configuration.features.browserAutomation &&
    (permission === null || configuration.browser[permission])
  );
}

export function assertToolEnabled(configuration: Configuration, tool: BrowserToolName): void {
  if (!isToolEnabled(configuration, tool)) {
    throw new IrtiqaError('FEATURE_DISABLED');
  }
}

export function authorizeBrowserAction(
  configuration: Configuration,
  action: BrowserAction,
  target: PageTarget,
  { autoMode = false } = {},
): { requiresApproval: boolean } {
  assertToolEnabled(configuration, action.tool);
  assertOriginAllowed(configuration, target.url);

  if (action.tool === 'browser_navigate') {
    assertOriginAllowed(configuration, action.input.url);
  }
  if (action.tool === 'browser_click' && target.element?.href) {
    assertToolEnabled(configuration, 'browser_navigate');
    assertOriginAllowed(configuration, target.element.href);
  }

  return {
    requiresApproval: applicableApprovals(action, target).some(
      (approval) =>
        configuration.approvals[approval] === 'required' &&
        (!autoMode || approval === 'formSubmission'),
    ),
  };
}

export function assertAutoModeAllowed({ claude }: Configuration): void {
  if (!claude.allowAutoMode) {
    throw new IrtiqaError('FEATURE_DISABLED', 'Auto mode is disabled by policy.');
  }
}

function applicableApprovals(action: BrowserAction, target: PageTarget): ApprovalName[] {
  switch (action.tool) {
    case 'browser_navigate':
      return ['browserNavigation'];
    case 'browser_type':
      return ['browserTextInput'];
    case 'browser_click':
      if (target.element?.submitsForm) {
        return ['browserClick', 'formSubmission'];
      }
      return target.element?.href ? ['browserClick', 'browserNavigation'] : ['browserClick'];
    default:
      return [];
  }
}
