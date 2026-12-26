import { z } from 'zod';

const elementIdentity = z.strictObject({
  tagName: z.string().max(100),
  id: z.string().max(200).optional(),
  classes: z.array(z.string().max(200)).max(30),
  role: z.string().max(100).optional(),
});

export const elementContextSchema = elementIdentity.extend({
  ref: z.string().max(40),
  label: z.string().max(300).optional(),
  text: z.string().max(1_000).optional(),
  html: z.string().max(5_000).optional(),
  selector: z.string().max(1_000),
  parent: elementIdentity.optional(),
  box: z.strictObject({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
  }),
  styles: z.record(z.string(), z.string().max(500)).optional(),
  pageTitle: z.string().max(300),
  url: z.string().max(2_000),
});

export const MAX_NOTE_LENGTH = 2_000;

export const elementNoteSchema = z.strictObject({
  element: elementContextSchema,
  text: z.string().trim().min(1).max(MAX_NOTE_LENGTH).optional(),
});

export const elementSummarySchema = z.strictObject({
  ref: z.string(),
  type: z.string(),
  label: z.string().optional(),
  disabled: z.boolean(),
  sensitive: z.boolean(),
});

export type ElementContext = z.infer<typeof elementContextSchema>;
export type ElementNote = z.infer<typeof elementNoteSchema>;
export type ElementSummary = z.infer<typeof elementSummarySchema>;
