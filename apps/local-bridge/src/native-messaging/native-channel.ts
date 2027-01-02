import type { Readable, Writable } from 'node:stream';
import {
  type BridgeMessageDraft,
  bridgeMessageSchema,
  createMessage,
  type ExtensionMessage,
  extensionMessageSchema,
  MessageDeduplicator,
} from '@irtiqa/messaging-protocol';
import { errorCatalog } from '@irtiqa/shared-types';
import { encodeFrame, FrameDecoder } from './framing';

export type SendToExtension = (draft: BridgeMessageDraft) => void;

export class NativeChannel {
  private readonly decoder = new FrameDecoder();
  private readonly deduplicator = new MessageDeduplicator();

  constructor(
    private readonly input: Readable,
    private readonly output: Writable,
  ) {}

  listen(onMessage: (message: ExtensionMessage) => void, onClose: () => void): void {
    this.input.on('data', (chunk: Buffer) => {
      try {
        for (const candidate of this.decoder.push(chunk)) {
          this.receive(candidate, onMessage);
        }
      } catch {
        onClose();
      }
    });
    this.input.on('end', onClose);
    this.output.on('error', onClose);
  }

  readonly send: SendToExtension = (draft) => {
    this.output.write(encodeFrame(bridgeMessageSchema.parse(createMessage(draft))));
  };

  private receive(candidate: unknown, onMessage: (message: ExtensionMessage) => void): void {
    const parsed = extensionMessageSchema.safeParse(candidate);
    if (!parsed.success) {
      this.send({
        type: 'ERROR',
        payload: { code: 'INVALID_MESSAGE', message: errorCatalog.INVALID_MESSAGE.message },
      });
      return;
    }
    if (!this.deduplicator.isDuplicate(parsed.data.id)) {
      onMessage(parsed.data);
    }
  }
}
