import { endianness } from 'node:os';

const HEADER_BYTES = 4;
const MAX_INBOUND_BYTES = 4 * 1024 * 1024;
export const MAX_OUTBOUND_BYTES = 1024 * 1024;

const littleEndian = endianness() === 'LE';

export function encodeFrame(message: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(message), 'utf8');
  if (body.length > MAX_OUTBOUND_BYTES) {
    throw new RangeError('Native message is too large');
  }
  const header = Buffer.alloc(HEADER_BYTES);
  if (littleEndian) {
    header.writeUInt32LE(body.length);
  } else {
    header.writeUInt32BE(body.length);
  }
  return Buffer.concat([header, body]);
}

export class FrameDecoder {
  private buffer = Buffer.alloc(0);

  push(chunk: Buffer): unknown[] {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const messages: unknown[] = [];
    while (this.buffer.length >= HEADER_BYTES) {
      const length = littleEndian ? this.buffer.readUInt32LE() : this.buffer.readUInt32BE();
      if (length > MAX_INBOUND_BYTES) {
        throw new RangeError('Native message is too large');
      }
      const end = HEADER_BYTES + length;
      if (this.buffer.length < end) {
        break;
      }
      messages.push(JSON.parse(this.buffer.toString('utf8', HEADER_BYTES, end)));
      this.buffer = this.buffer.subarray(end);
    }
    return messages;
  }
}
