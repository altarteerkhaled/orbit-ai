import { z } from 'zod';
import { errorDetailsSchema } from './messages';

export const MAX_IPC_LINE_LENGTH = 1_000_000;

export const ipcRequestSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('call'),
    id: z.string().max(100),
    token: z.string().max(200),
    tool: z.string().max(100),
    input: z.unknown(),
  }),
  z.strictObject({ type: z.literal('cancel'), id: z.string().max(100) }),
]);

export const ipcResponseSchema = z.strictObject({
  id: z.string(),
  result: z.discriminatedUnion('ok', [
    z.strictObject({ ok: z.literal(true), value: z.unknown() }),
    z.strictObject({ ok: z.literal(false), error: errorDetailsSchema }),
  ]),
});

export const bridgeEndpointSchema = z.strictObject({
  socketPath: z.string(),
  token: z.string(),
});

export type IpcRequest = z.infer<typeof ipcRequestSchema>;
export type IpcResponse = z.infer<typeof ipcResponseSchema>;
export type BridgeEndpoint = z.infer<typeof bridgeEndpointSchema>;
