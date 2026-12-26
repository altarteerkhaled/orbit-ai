import { z } from 'zod';
import { elementContextSchema, elementSummarySchema } from './element';

const ref = z.string().max(40).describe('Element reference returned by a previous browser tool');
const webUrl = z.url({ protocol: /^https?$/ }).max(2_000);
const location = { url: z.string(), title: z.string() };

export const browserTools = {
  browser_get_active_tab: {
    title: 'Get active tab',
    description: 'Identify the browser tab this task is authorized to use.',
    readOnly: true,
    input: z.strictObject({}),
    output: z.strictObject({ tabId: z.int(), ...location }),
  },
  browser_get_page_context: {
    title: 'Read page',
    description: 'Read the title, headings and visible text of the authorized page.',
    readOnly: true,
    input: z.strictObject({}),
    output: z.strictObject({ ...location, headings: z.array(z.string()), text: z.string() }),
  },
  browser_get_elements: {
    title: 'Find elements',
    description:
      'List visible interactive elements with stable references. Use query to filter by label, text or type.',
    readOnly: true,
    input: z.strictObject({
      query: z.string().max(200).optional(),
      limit: z.int().min(1).max(100).default(50),
    }),
    output: z.strictObject({ ...location, elements: z.array(elementSummarySchema) }),
  },
  browser_get_element: {
    title: 'Inspect element',
    description: 'Inspect one element in detail.',
    readOnly: true,
    input: z.strictObject({ ref }),
    output: z.strictObject({ visible: z.boolean(), element: elementContextSchema }),
  },
  browser_click: {
    title: 'Click element',
    description: 'Click one visible element. The user may be asked to approve it.',
    readOnly: false,
    input: z.strictObject({ ref }),
    output: z.strictObject({ clicked: z.literal(true), ...location }),
  },
  browser_type: {
    title: 'Enter text',
    description:
      'Replace the value of a text field, or choose an option of a select field by its label. Sensitive fields are refused.',
    readOnly: false,
    input: z.strictObject({ ref, text: z.string().max(5_000) }),
    output: z.strictObject({ entered: z.literal(true) }),
  },
  browser_scroll: {
    title: 'Scroll page',
    description: 'Scroll the page, or bring one element into view when ref is provided.',
    readOnly: true,
    input: z.strictObject({
      direction: z.enum(['up', 'down', 'top', 'bottom']).default('down'),
      ref: ref.optional(),
    }),
    output: z.strictObject({
      position: z.number(),
      atTop: z.boolean(),
      atBottom: z.boolean(),
    }),
  },
  browser_navigate: {
    title: 'Open page',
    description: 'Navigate the authorized tab to an approved absolute URL.',
    readOnly: false,
    input: z.strictObject({ url: webUrl }),
    output: z.strictObject(location),
  },
} as const;

export type BrowserToolName = keyof typeof browserTools;

export type BrowserToolInput<T extends BrowserToolName> = z.output<
  (typeof browserTools)[T]['input']
>;

export type BrowserToolOutput<T extends BrowserToolName> = z.output<
  (typeof browserTools)[T]['output']
>;

export type BrowserAction = {
  [T in BrowserToolName]: { tool: T; input: BrowserToolInput<T> };
}[BrowserToolName];

export const browserToolNames = Object.keys(browserTools) as [BrowserToolName, ...BrowserToolName[]];

export const browserActionSchema = z
  .strictObject({ tool: z.enum(browserToolNames), input: z.unknown() })
  .transform(({ tool, input }, context): BrowserAction => {
    const parsed = browserTools[tool].input.safeParse(input);
    if (!parsed.success) {
      context.addIssue({ code: 'custom', message: z.prettifyError(parsed.error) });
      return z.NEVER;
    }
    return { tool, input: parsed.data } as BrowserAction;
  });

export const pageTargetSchema = z.strictObject({
  tabId: z.int(),
  documentId: z.string(),
  url: z.string(),
  title: z.string(),
  element: z
    .strictObject({
      description: z.string(),
      fingerprint: z.string(),
      submitsForm: z.boolean(),
      href: z.string().optional(),
    })
    .optional(),
});

export type PageTarget = z.infer<typeof pageTargetSchema>;
