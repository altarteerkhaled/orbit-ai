import { describe, expect, it } from 'vitest';
import { encodeFrame, FrameDecoder, MAX_OUTBOUND_BYTES } from './framing';

describe('native messaging frames', () => {
  it('decodes messages split across chunks', () => {
    const frames = Buffer.concat([encodeFrame({ text: 'مرحبا' }), encodeFrame({ n: 2 })]);
    const decoder = new FrameDecoder();
    const decoded = [...frames].flatMap((byte) => decoder.push(Buffer.from([byte])));
    expect(decoded).toEqual([{ text: 'مرحبا' }, { n: 2 }]);
  });

  it('rejects oversized messages in both directions', () => {
    expect(() => encodeFrame('x'.repeat(MAX_OUTBOUND_BYTES))).toThrow(RangeError);
    expect(() => new FrameDecoder().push(Buffer.from([255, 255, 255, 127]))).toThrow(RangeError);
  });
});
