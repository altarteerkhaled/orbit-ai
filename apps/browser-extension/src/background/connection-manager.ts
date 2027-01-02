import {
  type Configuration,
  disableFeatures,
  expandHome,
  mostRestrictive,
} from '@irtiqa/configuration';
import {
  type BridgeMessage,
  bridgeMessageSchema,
  createMessage,
  type ExtensionMessageDraft,
  MessageDeduplicator,
  type MessageOf,
  PROTOCOL_VERSION,
} from '@irtiqa/messaging-protocol';
import { type ErrorCode, IrtiqaError, toErrorDetails } from '@irtiqa/shared-types';
import type { ConnectionSnapshot } from '../contracts/panel-protocol';
import { loadManagedConfiguration } from './managed-configuration';
import type { PanelHub } from './panel-hub';
import { loadPreferences } from './preferences';
import type { TaskAuthorizations } from './task-authorizations';

const NATIVE_HOST = 'com.irtiqa.bridge';
const HANDSHAKE_TIMEOUT_MS = 30_000;
const RECONNECT_DELAYS_MS = [1_000, 3_000, 10_000];

export type BrowserRequest = MessageOf<'BROWSER_TARGET_REQUEST' | 'BROWSER_ACTION_REQUEST'>;

export class ConnectionManager {
  onBrowserRequest: (request: BrowserRequest) => void = () => undefined;
  onActivity: (update: MessageOf<'ACTIVITY_UPDATE'>) => void = () => undefined;
  onTaskEnded: (taskId: string) => void = () => undefined;
  onChanged: () => void = () => undefined;
  snapshot: ConnectionSnapshot = { state: 'disconnected', managedByBrowser: false };

  private port?: chrome.runtime.Port;
  private companyPolicy?: Configuration;
  private deduplicator = new MessageDeduplicator();
  private handshakeTimer?: ReturnType<typeof setTimeout>;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private failedAttempts = 0;

  constructor(
    private readonly panels: PanelHub,
    private readonly tasks: TaskAuthorizations,
  ) {}

  get policy(): Configuration {
    if (this.snapshot.state !== 'connected' || !this.snapshot.policy) {
      throw new IrtiqaError('BRIDGE_DISCONNECTED');
    }
    return this.snapshot.policy;
  }

  ensureConnected(): void {
    if (!this.port) {
      void this.connect();
    }
  }

  reconnect(): void {
    this.failedAttempts = 0;
    this.disconnect();
    void this.connect();
  }

  disconnect(): void {
    clearTimeout(this.reconnectTimer);
    const { port } = this;
    this.release();
    port?.disconnect();
    this.update({ state: 'disconnected' });
  }

  send(draft: ExtensionMessageDraft): void {
    if (!this.port) {
      throw new IrtiqaError('BRIDGE_DISCONNECTED');
    }
    this.port.postMessage(createMessage(draft));
  }

  async applyPreferences(): Promise<void> {
    if (!this.companyPolicy || this.snapshot.state !== 'connected') {
      return;
    }
    const { disabledFeatures } = await loadPreferences();
    this.send(initMessage(disabledFeatures));
    this.update({ policy: disableFeatures(this.companyPolicy, disabledFeatures) });
  }

  private async connect(): Promise<void> {
    const port = chrome.runtime.connectNative(NATIVE_HOST);
    this.port = port;
    this.deduplicator = new MessageDeduplicator();
    this.update({ state: 'connecting', error: undefined });
    port.onMessage.addListener((message) => {
      if (port === this.port) {
        void this.receive(message);
      }
    });
    port.onDisconnect.addListener(() => {
      const reason = chrome.runtime.lastError?.message ?? '';
      if (port === this.port) {
        this.handleDisconnect(reason);
      }
    });
    this.handshakeTimer = setTimeout(() => this.fail('TIMEOUT'), HANDSHAKE_TIMEOUT_MS);
    const { disabledFeatures } = await loadPreferences();
    if (port === this.port) {
      port.postMessage(createMessage(initMessage(disabledFeatures)));
    }
  }

  private async receive(candidate: unknown): Promise<void> {
    const parsed = bridgeMessageSchema.safeParse(candidate);
    if (!parsed.success) {
      this.fail('INVALID_MESSAGE');
      return;
    }
    const message = parsed.data;
    if (this.deduplicator.isDuplicate(message.id)) {
      return;
    }
    switch (message.type) {
      case 'CONNECTION_STATUS':
        await this.completeHandshake(message);
        break;
      case 'BROWSER_TARGET_REQUEST':
      case 'BROWSER_ACTION_REQUEST':
        this.onBrowserRequest(message);
        break;
      default:
        this.trackTask(message);
        this.panels.broadcast({ type: 'bridge', message });
    }
  }

  private trackTask(message: BridgeMessage): void {
    if (message.type === 'APPROVAL_REQUIRED') {
      this.tasks.expectApproval(message);
    }
    if (message.type === 'SECURITY_WARNING') {
      this.tasks.stopAutoMode(message.taskId);
    }
    if (message.type === 'ACTIVITY_UPDATE') {
      this.onActivity(message);
    }
    if (message.type === 'CHAT_RESPONSE_COMPLETE' || message.type === 'TASK_CANCEL') {
      this.onTaskEnded(message.taskId);
      this.tasks.revoke(message.taskId);
    }
  }

  private async completeHandshake({ payload }: MessageOf<'CONNECTION_STATUS'>): Promise<void> {
    clearTimeout(this.handshakeTimer);
    if (payload.state !== 'connected' || !payload.policy) {
      this.update({ state: payload.state, error: payload.error, policy: undefined });
      return;
    }
    try {
      const managed = await loadManagedConfiguration();
      this.companyPolicy = managed
        ? mostRestrictive(expandHome(managed, payload.home ?? '~'), payload.policy)
        : payload.policy;
      const { disabledFeatures } = await loadPreferences();
      this.failedAttempts = 0;
      this.update({
        state: 'connected',
        error: undefined,
        policy: disableFeatures(this.companyPolicy, disabledFeatures),
        policySource: payload.policySource,
        managedByBrowser: managed !== undefined,
        companyFeatures: this.companyPolicy.features,
      });
    } catch (error) {
      this.update({ state: 'restricted', error: toErrorDetails(error), policy: undefined });
    }
  }

  private handleDisconnect(reason: string): void {
    const wasFailing = this.snapshot.state !== 'connected' && this.snapshot.state !== 'connecting';
    this.release();
    if (wasFailing) {
      return;
    }
    const missing = /not found|forbidden/i.test(reason);
    this.update({
      state: 'disconnected',
      error: toErrorDetails(
        new IrtiqaError(missing ? 'BRIDGE_NOT_INSTALLED' : 'BRIDGE_DISCONNECTED'),
      ),
      policy: undefined,
    });
    const delay = RECONNECT_DELAYS_MS[this.failedAttempts];
    if (!missing && delay !== undefined && !this.panels.isEmpty) {
      this.failedAttempts += 1;
      this.reconnectTimer = setTimeout(() => this.ensureConnected(), delay);
    }
  }

  private fail(code: ErrorCode): void {
    const { port } = this;
    this.release();
    port?.disconnect();
    this.update({ state: 'error', error: toErrorDetails(new IrtiqaError(code)), policy: undefined });
  }

  private release(): void {
    clearTimeout(this.handshakeTimer);
    this.port = undefined;
    this.companyPolicy = undefined;
    this.tasks.revokeAll();
  }

  private update(changes: Partial<ConnectionSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...changes };
    this.panels.broadcast({ type: 'connection', connection: this.snapshot });
    this.onChanged();
  }
}

function initMessage(disabledFeatures: MessageOf<'CONNECTION_INIT'>['payload']['disabledFeatures']) {
  return {
    type: 'CONNECTION_INIT' as const,
    payload: { protocolVersion: PROTOCOL_VERSION, disabledFeatures },
  };
}
