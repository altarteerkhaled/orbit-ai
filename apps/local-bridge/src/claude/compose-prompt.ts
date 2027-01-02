import type { ElementNote, MessageOf } from '@irtiqa/messaging-protocol';

type ChatPayload = MessageOf<'CHAT_REQUEST'>['payload'];

export function composePrompt({ text, notes = [], page }: ChatPayload): string {
  if (!page && notes.length === 0) {
    return text;
  }
  const selectedElements = notes.map((note, index) => describe(note, index + 1, page));
  const context = JSON.stringify(
    { page, ...(notes.length && { selectedElements }) },
    null,
    2,
  ).replaceAll('<', '\\u003c');
  const instructions = notes.flatMap((note, index) =>
    note.text ? [`- Element ${index + 1}: ${note.text}`] : [],
  );
  return [
    `<browser_context>\n${context}\n</browser_context>`,
    text,
    ...(instructions.length
      ? [`The user's notes on selectedElements:\n${instructions.join('\n')}`]
      : []),
  ].join('\n\n');
}

function describe({ element }: ElementNote, number: number, page: ChatPayload['page']) {
  const { ref, ...details } = element;
  const isOnPage = ref && page && isSamePage(page.url, element.url);
  return { number, ...(isOnPage && { ref }), ...details };
}

function isSamePage(pageUrl: string, elementUrl: string): boolean {
  const { origin, pathname } = new URL(pageUrl);
  return `${origin}${pathname}` === elementUrl;
}
