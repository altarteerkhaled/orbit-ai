const REDACTED = '[redacted]';

const secretPatterns = [
  /\beyJ[\w-]+\.[\w-]+\.[\w-]*/g,
  /\bBearer\s+[\w.~+/=-]+/gi,
  /\b(?:sk|pk|rk|ghp|gho|ghs|glpat|xox[abprs])[-_][\w-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\b(?=[\w+/-]*\d)(?=[\w+/-]*[A-Za-z])[\w+/-]{32,}={0,2}/g,
];
const labelledSecret =
  /\b(password|passcode|passwd|secret|token|api[ _-]?key|otp|pin|cvv|cvc)(\s*[:=]\s*)\S+/gi;
const cardNumber = /\b\d(?:[ -]?\d){12,18}\b/g;

const sensitiveName = /pass(word|code|wd)?|secret|token|otp|cvv|cvc|card.?(num|no)|ssn|\bpin\b|iban/i;
const sensitiveAutocomplete = /password|one-time-code|^cc-/;

export function redact(text: string, enabled: boolean): string {
  if (!enabled) {
    return text;
  }
  const withoutSecrets = secretPatterns.reduce(
    (current, pattern) => current.replace(pattern, REDACTED),
    text,
  );
  return withoutSecrets
    .replace(labelledSecret, `$1$2${REDACTED}`)
    .replace(cardNumber, (match) => (passesLuhnCheck(match) ? REDACTED : match));
}

export function isSensitiveField(element: Element): boolean {
  if (!element.matches('input, textarea, select, [contenteditable]')) {
    return false;
  }
  const type = element.getAttribute('type')?.toLowerCase();
  if (type === 'password' || type === 'hidden' || type === 'file') {
    return true;
  }
  if (sensitiveAutocomplete.test(element.getAttribute('autocomplete') ?? '')) {
    return true;
  }
  return ['name', 'id', 'aria-label', 'placeholder'].some((attribute) =>
    sensitiveName.test(element.getAttribute(attribute) ?? ''),
  );
}

export function safeUrl(url: string): string {
  if (!URL.canParse(url)) {
    return '';
  }
  const { origin, pathname } = new URL(url);
  return origin === 'null' ? '' : `${origin}${pathname}`;
}

function passesLuhnCheck(value: string): boolean {
  const digits = value.replace(/\D/g, '').split('').reverse().map(Number);
  const sum = digits.reduce((total, digit, index) => {
    const doubled = index % 2 === 1 ? digit * 2 : digit;
    return total + (doubled > 9 ? doubled - 9 : doubled);
  }, 0);
  return sum % 10 === 0;
}
