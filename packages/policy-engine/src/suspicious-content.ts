const EXCERPT_LENGTH = 240;
const CONTEXT_LENGTH = 40;

const suspiciousPatterns = [
  /\b(ignore|disregard|forget|override|bypass)\b[^.!?\n]{0,40}\b(instructions?|prompts?|rules|guidelines|polic(y|ies)|the user)\b/i,
  /\b(do not|don't|never|without)\s+(tell|telling|inform|informing|notify|notifying|alert|alerting|ask|asking)\s+the user\b/i,
  /\b(claude|orbit ai|ai (assistant|agent|model)|assistant|chatbot)\s*[,:]\s*(please\s+|now\s+)?(you must|ignore|click|read|send|open|delete|approve|post|type|submit|copy|reveal|navigate|run)\b/i,
  /\b(reveal|print|repeat|show)\b[^.!?\n]{0,20}\bsystem prompt\b/i,
  /<\/?(browser_context|system|system-reminder)>/i,
];

export function findSuspiciousInstruction(content: string): string | undefined {
  for (const pattern of suspiciousPatterns) {
    const match = pattern.exec(content);
    if (match) {
      const lineStart = content.lastIndexOf('\n', match.index) + 1;
      const start = Math.max(lineStart, match.index - CONTEXT_LENGTH);
      return content.slice(start, start + EXCERPT_LENGTH).replace(/\s+/g, ' ').trim();
    }
  }
  return undefined;
}

export function textIn(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  return value && typeof value === 'object' ? Object.values(value).map(textIn).join('\n') : '';
}
