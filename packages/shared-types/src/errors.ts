interface ErrorDefinition {
  message: string;
  recovery: string;
}

export const errorCatalog = {
  BRIDGE_NOT_INSTALLED: {
    message: 'The local bridge is not installed.',
    recovery: 'Run "npm run bridge:install", then select Retry.',
  },
  BRIDGE_DISCONNECTED: {
    message: 'The local bridge stopped responding.',
    recovery: 'Select Retry to reconnect.',
  },
  CLAUDE_NOT_INSTALLED: {
    message: 'Claude Code was not found on this computer.',
    recovery: 'Install Claude Code, reinstall the bridge, then select Retry.',
  },
  CLAUDE_NOT_AUTHENTICATED: {
    message: 'Claude Code is not signed in.',
    recovery: 'Set up the authentication method approved by your company, then select Retry.',
  },
  CLAUDE_AUTHENTICATION_NOT_APPROVED: {
    message: 'The active Claude authentication method is not approved by company policy.',
    recovery: 'Switch Claude Code to an approved method, then select Retry.',
  },
  CLAUDE_FAILED: {
    message: 'Claude stopped before finishing the request.',
    recovery: 'Send the message again or start a new conversation.',
  },
  INVALID_CONFIGURATION: {
    message: 'The company configuration is missing or invalid, so all features are locked.',
    recovery: 'Ask your administrator to correct the configuration.',
  },
  INVALID_MESSAGE: {
    message: 'A message was rejected because it did not match the expected format.',
    recovery: 'Make sure the extension and the bridge are the same version.',
  },
  FEATURE_DISABLED: {
    message: 'This feature is disabled by policy.',
    recovery: 'Ask your administrator if you need it.',
  },
  ORIGIN_NOT_ALLOWED: {
    message: 'This website is not approved.',
    recovery: 'Open an approved website or ask your administrator to approve this one.',
  },
  SITE_ACCESS_REQUIRED: {
    message: 'Chrome has not granted access to this website yet.',
    recovery: 'Select "Allow access" in the side panel.',
  },
  TASK_NOT_AUTHORIZED: {
    message: 'This request does not belong to an active, authorized task.',
    recovery: 'Send a new message to start a task.',
  },
  TASK_BUSY: {
    message: 'A task is already running in this conversation.',
    recovery: 'Wait for it to finish or stop it.',
  },
  TASK_CANCELLED: {
    message: 'The task was stopped.',
    recovery: 'Send a new message to continue.',
  },
  ACTION_LIMIT_REACHED: {
    message: 'The task reached its browser action limit.',
    recovery: 'Send a new message to continue with a fresh limit.',
  },
  APPROVAL_REQUIRED: {
    message: 'This action has no matching user approval.',
    recovery: 'Ask Claude to try the action again and approve it.',
  },
  APPROVAL_REJECTED: {
    message: 'The user rejected this action.',
    recovery: 'Tell Claude what to do instead.',
  },
  APPROVAL_EXPIRED: {
    message: 'The approval request expired.',
    recovery: 'Ask Claude to try the action again.',
  },
  TAB_CLOSED: {
    message: 'The browser tab was closed.',
    recovery: 'Open the page again and send a new message.',
  },
  TAB_NOT_ACTIVE: {
    message: 'The authorized tab is no longer the active tab.',
    recovery: 'Return to the original tab and try again.',
  },
  PAGE_CHANGED: {
    message: 'The page changed after the action was requested.',
    recovery: 'Read the page again before retrying.',
  },
  ELEMENT_NOT_FOUND: {
    message: 'The element no longer exists on the page.',
    recovery: 'Select the element again or list the page elements.',
  },
  ELEMENT_NOT_INTERACTABLE: {
    message: 'The element is hidden, disabled or covered.',
    recovery: 'Make the element available and try again.',
  },
  SENSITIVE_FIELD: {
    message: 'This field holds sensitive information and cannot be used.',
    recovery: 'Fill in this field yourself.',
  },
  PROJECT_UNAVAILABLE: {
    message: 'The project directory is unavailable or not approved.',
    recovery: 'Start a new conversation and choose an approved project.',
  },
  OUTSIDE_PROJECT: {
    message: 'This path is outside the project of this conversation.',
    recovery: 'Start a new conversation and choose the project that contains it.',
  },
  PROJECT_CHANGED: {
    message: 'This conversation belongs to a different project.',
    recovery: 'Start a new conversation to use another project.',
  },
  SESSION_EXPIRED: {
    message: 'This conversation has expired.',
    recovery: 'Start a new conversation.',
  },
  TIMEOUT: {
    message: 'The request took too long.',
    recovery: 'Try again.',
  },
  INTERNAL_ERROR: {
    message: 'Something went wrong.',
    recovery: 'Try again. If this keeps happening, contact support.',
  },
} as const satisfies Record<string, ErrorDefinition>;

export type ErrorCode = keyof typeof errorCatalog;

export const errorCodes = Object.keys(errorCatalog) as [ErrorCode, ...ErrorCode[]];

export interface ErrorDetails {
  code: ErrorCode;
  message: string;
}

export class IrtiqaError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string = errorCatalog[code].message,
  ) {
    super(message);
    this.name = 'IrtiqaError';
  }
}

export function toErrorDetails(error: unknown): ErrorDetails {
  if (error instanceof IrtiqaError) {
    return { code: error.code, message: error.message };
  }
  return { code: 'INTERNAL_ERROR', message: errorCatalog.INTERNAL_ERROR.message };
}
