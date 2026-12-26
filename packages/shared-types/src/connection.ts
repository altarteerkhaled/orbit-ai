export const connectionStates = [
  'connecting',
  'connected',
  'disconnected',
  'claudeUnavailable',
  'restricted',
  'error',
] as const;

export type ConnectionState = (typeof connectionStates)[number];

export const policySources = ['administrator', 'development'] as const;

export type PolicySource = (typeof policySources)[number];
