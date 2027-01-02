import { configurationSchema, userPreferencesSchema } from '@irtiqa/configuration';
import { connectionStates, errorCodes, policySources } from '@irtiqa/shared-types';
import { z } from 'zod';
import { browserActionSchema, browserToolNames, pageTargetSchema } from './browser-tools';
import { elementNoteSchema } from './element';

export const PROTOCOL_VERSION = 4;
export const MAX_ELEMENT_NOTES = 20;

const id = z.string().min(1).max(100);

export const errorDetailsSchema = z.strictObject({
  code: z.enum(errorCodes),
  message: z.string().max(2_000),
});

function resultOf<T extends z.ZodType>(value: T) {
  return z.discriminatedUnion('ok', [
    z.strictObject({ ok: z.literal(true), value }),
    z.strictObject({ ok: z.literal(false), error: errorDetailsSchema }),
  ]);
}

const envelope = { id, timestamp: z.int().positive() };
const session = { sessionId: id };
const task = { ...session, taskId: id };
const request = { ...task, requestId: id };

function message<T extends string, P extends z.ZodType, C extends z.ZodRawShape>(
  type: T,
  payload: P,
  context: C,
) {
  return z.strictObject({ ...envelope, ...context, type: z.literal(type), payload });
}

const taskCancel = message('TASK_CANCEL', z.strictObject({}), task);

const pageSchema = z.strictObject({
  tabId: z.int(),
  url: z.string().max(2_000),
  title: z.string().max(300),
});

const projectSchema = z.strictObject({
  directory: z.string(),
  name: z.string(),
  branch: z.string().optional(),
});

export const extensionMessageSchema = z.discriminatedUnion('type', [
  message(
    'CONNECTION_INIT',
    z.strictObject({
      protocolVersion: z.int(),
      disabledFeatures: userPreferencesSchema.shape.disabledFeatures,
    }),
    {},
  ),
  message(
    'CHAT_REQUEST',
    z.strictObject({
      text: z.string().trim().min(1).max(20_000),
      continues: z.boolean(),
      autoMode: z.boolean().optional(),
      notes: z.array(elementNoteSchema).max(MAX_ELEMENT_NOTES).optional(),
      page: pageSchema.optional(),
      projectDirectory: z.string().max(1_000).optional(),
    }),
    task,
  ),
  message('BROWSER_TARGET_RESULT', resultOf(pageTargetSchema), request),
  message('BROWSER_ACTION_RESULT', resultOf(z.unknown()), request),
  message('APPROVAL_RESPONSE', z.strictObject({ approved: z.boolean() }), request),
  message('SESSION_END', z.strictObject({}), session),
  message(
    'SESSION_DELETE',
    z.strictObject({ projectDirectory: z.string().max(1_000).optional() }),
    { sessionId: z.uuid() },
  ),
  message('PROJECT_LIST_REQUEST', z.strictObject({}), {}),
  taskCancel,
]);

const approvalKinds = ['browserAction', 'sourceCodeChange', 'terminalSession'] as const;
const activityStatuses = ['running', 'awaitingApproval', 'succeeded', 'failed'] as const;
const chatOutcomes = ['completed', 'cancelled', 'failed'] as const;

export const bridgeMessageSchema = z.discriminatedUnion('type', [
  message(
    'CONNECTION_STATUS',
    z.strictObject({
      state: z.enum(connectionStates),
      error: errorDetailsSchema.optional(),
      policy: configurationSchema.optional(),
      policySource: z.enum(policySources).optional(),
      home: z.string().optional(),
    }),
    {},
  ),
  message('CHAT_RESPONSE_CHUNK', z.strictObject({ text: z.string() }), task),
  message(
    'CHAT_RESPONSE_COMPLETE',
    z.strictObject({ outcome: z.enum(chatOutcomes), error: errorDetailsSchema.optional() }),
    task,
  ),
  message('BROWSER_TARGET_REQUEST', z.strictObject({ action: browserActionSchema }), request),
  message(
    'BROWSER_ACTION_REQUEST',
    z.strictObject({ action: browserActionSchema, target: pageTargetSchema }),
    request,
  ),
  message(
    'APPROVAL_REQUIRED',
    z.strictObject({
      kind: z.enum(approvalKinds),
      action: z.string(),
      target: z.string(),
      website: z.string().optional(),
      detail: z.string().optional(),
      expiresAt: z.int(),
    }),
    request,
  ),
  message(
    'ACTIVITY_UPDATE',
    z.strictObject({
      tool: z.enum(browserToolNames).or(z.literal('source_code')),
      status: z.enum(activityStatuses),
      summary: z.string(),
      error: errorDetailsSchema.optional(),
    }),
    request,
  ),
  message('SECURITY_WARNING', z.strictObject({ excerpt: z.string() }), task),
  message('PROJECT_LIST', z.strictObject({ projects: z.array(projectSchema) }), {}),
  message('ERROR', errorDetailsSchema, { sessionId: id.optional(), taskId: id.optional() }),
  taskCancel,
]);

export type Project = z.infer<typeof projectSchema>;
export type ExtensionMessage = z.infer<typeof extensionMessageSchema>;
export type BridgeMessage = z.infer<typeof bridgeMessageSchema>;
export type IrtiqaMessage = ExtensionMessage | BridgeMessage;
export type MessageOf<T extends IrtiqaMessage['type'], M extends IrtiqaMessage = IrtiqaMessage> =
  Extract<M, { type: T }>;

type Draft<M> = M extends IrtiqaMessage ? Omit<M, 'id' | 'timestamp'> : never;
export type ExtensionMessageDraft = Draft<ExtensionMessage>;
export type BridgeMessageDraft = Draft<BridgeMessage>;

export function createMessage<D extends ExtensionMessageDraft | BridgeMessageDraft>(
  draft: D,
): D & { id: string; timestamp: number } {
  return { ...draft, id: crypto.randomUUID(), timestamp: Date.now() };
}
