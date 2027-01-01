import { z } from 'zod';

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const originPattern = z.string().regex(/^https?:\/\/(\*\.)?[A-Za-z0-9.-]+(:\d{1,5})?$/);
const absolutePath = z.string().regex(/^(\/|[A-Za-z]:[\\/])/);
const configuredPath = z.string().regex(/^(\/|~[\\/]|[A-Za-z]:[\\/])/);
const approvalRule = z.enum(['required', 'notRequired']);
const theme = z.enum(['light', 'dark', 'system']);

export const authenticationMethods = [
  'apiKey',
  'bedrock',
  'vertex',
  'foundry',
  'gateway',
  'claudeSubscription',
] as const;

const application = z.strictObject({
  name: z.string().min(1).max(40),
  primaryColor: hexColor,
  accentColor: hexColor,
  theme,
});

const features = z.strictObject({
  chat: z.boolean(),
  elementInspector: z.boolean(),
  browserAutomation: z.boolean(),
  sourceCodeAccess: z.boolean(),
  sourceCodeEditing: z.boolean(),
});

const browser = z.strictObject({
  enabled: z.boolean(),
  activeTabOnly: z.boolean(),
  allowedOrigins: z.array(originPattern),
  blockedOrigins: z.array(originPattern),
  allowNavigation: z.boolean(),
  allowClick: z.boolean(),
  allowTextInput: z.boolean(),
  allowScroll: z.boolean(),
  allowPageReading: z.boolean(),
});

const dataCollection = z.strictObject({
  elementHtml: z.boolean(),
  elementText: z.boolean(),
  elementCss: z.boolean(),
  sensitiveDataRedaction: z.boolean(),
});

const approvals = z.strictObject({
  browserNavigation: approvalRule,
  browserClick: approvalRule,
  browserTextInput: approvalRule,
  formSubmission: approvalRule,
  sourceCodeChanges: approvalRule,
});

const claude = z.strictObject({
  allowedAuthentication: z.array(z.enum(authenticationMethods)),
  allowTerminalSessions: z.boolean(),
  allowAutoMode: z.boolean(),
  sessionTimeoutSeconds: z.int().min(30).max(86_400),
  taskTimeoutSeconds: z.int().min(30).max(3_600),
  actionTimeoutSeconds: z.int().min(1).max(120),
  approvalTimeoutSeconds: z.int().min(5).max(600),
  maxBrowserActionsPerTask: z.int().min(1).max(200),
  allowedProjectDirectories: z.array(configuredPath),
  projectRoots: z.array(configuredPath),
  projects: z.array(z.strictObject({ origin: originPattern, directory: configuredPath })),
});

const privacy = z.strictObject({
  persistConversations: z.boolean(),
  maxSavedConversations: z.int().min(1).max(20),
});

export const configurationSchema = z.strictObject({
  application,
  features,
  browser,
  dataCollection,
  approvals,
  claude,
  privacy,
});

export const managedConfigurationSchema = z.strictObject({
  application: application.partial().optional(),
  features: features.partial().optional(),
  browser: browser.partial().optional(),
  dataCollection: dataCollection.partial().optional(),
  approvals: approvals.partial().optional(),
  claude: claude.partial().optional(),
  privacy: privacy.partial().optional(),
});

export const userPreferencesSchema = z.strictObject({
  theme: theme.optional(),
  disabledFeatures: z.array(features.keyof()).default([]),
  projectDirectories: z.record(z.string(), absolutePath.or(z.literal(''))).default({}),
});

export type Configuration = z.infer<typeof configurationSchema>;
export type ManagedConfiguration = z.infer<typeof managedConfigurationSchema>;
export type UserPreferences = z.infer<typeof userPreferencesSchema>;
export type FeatureName = keyof Configuration['features'];
export type ApprovalName = keyof Configuration['approvals'];
export type AuthenticationMethod = (typeof authenticationMethods)[number];
