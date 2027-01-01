import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  applyManagedConfiguration,
  defaultConfiguration,
  disableFeatures,
  expandHome,
  isProjectAllowed,
  managedConfigurationSchema,
  matchesOriginPattern,
  mostRestrictive,
} from './index';

const withBrowser = (browser: Partial<typeof defaultConfiguration.browser>) =>
  applyManagedConfiguration(defaultConfiguration, { browser });

describe('configuration', () => {
  it('denies every website and state-changing action by default', () => {
    const { browser, features, approvals } = defaultConfiguration;
    expect(browser.allowedOrigins).toEqual([]);
    expect([browser.allowClick, browser.allowTextInput, browser.allowNavigation]).toEqual([
      false,
      false,
      false,
    ]);
    expect(features.sourceCodeEditing).toBe(false);
    expect(new Set(Object.values(approvals))).toEqual(new Set(['required']));
  });

  it.each(['development.config.json', 'enterprise.config.example.json'])('accepts %s', (file) => {
    const content = JSON.parse(readFileSync(`config/${file}`, 'utf8'));
    expect(managedConfigurationSchema.safeParse(content).success).toBe(true);
  });

  it.each([
    { browser: { allowedOrigins: ['*'] } },
    { browser: { allowedOrigins: ['https://example.com/path'] } },
    { browser: { allowEverything: true } },
    { approvals: { browserClick: 'never' } },
    { claude: { maxBrowserActionsPerTask: 0 } },
    { unknownSection: {} },
  ])('rejects invalid configuration %j', (candidate) => {
    expect(managedConfigurationSchema.safeParse(candidate).success).toBe(false);
  });

  it('enforces the most restrictive value when policies conflict', () => {
    const chrome = applyManagedConfiguration(defaultConfiguration, {
      browser: { allowClick: true, allowedOrigins: ['https://a.example.com', 'https://b.test'] },
      approvals: { browserClick: 'notRequired' },
      claude: { maxBrowserActionsPerTask: 5 },
    });
    const bridge = applyManagedConfiguration(defaultConfiguration, {
      browser: {
        allowClick: false,
        allowedOrigins: ['https://*.example.com'],
        blockedOrigins: ['https://x.test'],
      },
    });
    const effective = mostRestrictive(chrome, bridge);
    expect(effective.browser.allowClick).toBe(false);
    expect(effective.browser.allowedOrigins).toEqual(['https://a.example.com']);
    expect(effective.browser.blockedOrigins).toEqual(['https://x.test']);
    expect(effective.approvals.browserClick).toBe('required');
    expect(effective.claude.maxBrowserActionsPerTask).toBe(5);
  });

  it('keeps only projects that both policies allow', () => {
    const chrome = applyManagedConfiguration(defaultConfiguration, {
      claude: { projectRoots: ['/home/me/projects'] },
      privacy: { persistConversations: true, maxSavedConversations: 2 },
    });
    const bridge = applyManagedConfiguration(defaultConfiguration, {
      claude: { allowedProjectDirectories: ['/home/me/projects/app', '/srv/other'] },
      privacy: { persistConversations: true },
    });
    const { claude, privacy } = mostRestrictive(chrome, bridge);
    expect(claude.allowedProjectDirectories).toEqual(['/home/me/projects/app']);
    expect(claude.projectRoots).toEqual([]);
    expect(privacy).toEqual({ persistConversations: true, maxSavedConversations: 2 });
  });

  it('expands the home directory in project paths', () => {
    const configured = applyManagedConfiguration(defaultConfiguration, {
      claude: { projectRoots: ['~/projects'], allowedProjectDirectories: ['/srv/a'] },
    });
    const { claude } = expandHome(configured, '/home/me');
    expect(claude.projectRoots).toEqual(['/home/me/projects']);
    expect(claude.allowedProjectDirectories).toEqual(['/srv/a']);
  });

  it('gives Windows project paths one spelling', () => {
    const configured = applyManagedConfiguration(
      defaultConfiguration,
      managedConfigurationSchema.parse({
        claude: { projectRoots: ['~/projects', 'd:/work/'], allowedProjectDirectories: ['C:\\a'] },
      }),
    );
    const { claude } = expandHome(configured, 'C:\\Users\\me');
    expect(claude.projectRoots).toEqual(['C:\\Users\\me\\projects', 'D:\\work']);
    expect(claude.allowedProjectDirectories).toEqual(['C:\\a']);
  });

  it.each([
    ['D:\\work\\app', true],
    ['D:\\work', false],
    ['D:\\work\\app\\src', false],
    ['D:\\work\\app/../../secret', false],
    ['D:\\work\\..', false],
    ['D:\\work\\app:stream', false],
    ['D:\\workshop\\app', false],
  ])('checks the Windows project %s: %s', (directory, expected) => {
    const configured = applyManagedConfiguration(defaultConfiguration, {
      claude: { projectRoots: ['D:\\work'] },
    });
    expect(isProjectAllowed(configured, directory)).toBe(expected);
  });

  it('refuses relative and network project paths', () => {
    for (const path of ['projects', 'C:projects', '\\\\server\\share']) {
      const claude = { projectRoots: [path] };
      expect(managedConfigurationSchema.safeParse({ claude }).success).toBe(false);
    }
  });

  it('lets users turn features off but never on', () => {
    expect(disableFeatures(defaultConfiguration, ['chat']).features.chat).toBe(false);
    expect(disableFeatures(defaultConfiguration, []).features.sourceCodeEditing).toBe(false);
  });

  it('keeps defaults that company policy does not mention', () => {
    expect(withBrowser({ allowClick: true }).browser.activeTabOnly).toBe(true);
  });

  it.each([
    ['https://app.example.com', 'https://app.example.com', true],
    ['https://app.example.com', 'https://*.example.com', true],
    ['https://example.com', 'https://*.example.com', false],
    ['https://evilexample.com', 'https://*.example.com', false],
    ['http://app.example.com', 'https://*.example.com', false],
    ['http://localhost:4201', 'http://localhost:4200', false],
    ['https://app.example.com.evil.test', 'https://app.example.com', false],
  ])('matches %s against %s: %s', (origin, pattern, expected) => {
    expect(matchesOriginPattern(origin, pattern)).toBe(expected);
  });
});
