import type { Configuration, FeatureName } from '@irtiqa/configuration';
import type {
  BridgeMessage,
  ElementContext,
  ExtensionMessageDraft,
  MessageOf,
} from '@irtiqa/messaging-protocol';
import type { NotePin } from './content-protocol';
import type { ConnectionState, ErrorDetails, PolicySource } from '@irtiqa/shared-types';

export const PANEL_PORT = 'irtiqa-panel';
export const PREFERENCES_KEY = 'preferences';

export type PageAccess = 'none' | 'allowed' | 'blocked' | 'permissionRequired';

export interface PageStatus {
  access: PageAccess;
  tabId?: number;
  url?: string;
  title?: string;
}

export interface ConnectionSnapshot {
  state: ConnectionState;
  error?: ErrorDetails;
  policy?: Configuration;
  policySource?: PolicySource;
  managedByBrowser: boolean;
  companyFeatures?: Record<FeatureName, boolean>;
}

type PanelChatRequest = Omit<Extract<ExtensionMessageDraft, { type: 'CHAT_REQUEST' }>, 'payload'> & {
  payload: Omit<MessageOf<'CHAT_REQUEST'>['payload'], 'page'>;
};

export type PanelCommand =
  | { type: 'open'; windowId: number }
  | { type: 'reconnect' }
  | { type: 'startInspection' }
  | { type: 'stopInspection' }
  | { type: 'showPins'; pins: NotePin[] }
  | {
      type: 'send';
      message:
        | PanelChatRequest
        | Extract<
            ExtensionMessageDraft,
            {
              type:
                | 'APPROVAL_RESPONSE'
                | 'TASK_CANCEL'
                | 'SESSION_END'
                | 'SESSION_DELETE'
                | 'PROJECT_LIST_REQUEST';
            }
          >;
    };

export type PanelEvent =
  | { type: 'connection'; connection: ConnectionSnapshot }
  | { type: 'page'; page: PageStatus }
  | { type: 'inspection'; active: boolean; error?: ErrorDetails }
  | { type: 'elementSelected'; element: ElementContext }
  | { type: 'noteWritten'; id: string; text: string }
  | { type: 'selectionInvalidated' }
  | { type: 'bridge'; message: BridgeMessage };
