const WILDCARD = '://*.';

export function matchesOriginPattern(origin: string, pattern: string): boolean {
  if (!pattern.includes(WILDCARD)) {
    return normalizeOrigin(pattern) === origin;
  }
  const base = new URL(pattern.replace(WILDCARD, '://'));
  const candidate = new URL(origin.replace(WILDCARD, '://'));
  return (
    candidate.protocol === base.protocol &&
    candidate.port === base.port &&
    candidate.hostname.endsWith(`.${base.hostname}`)
  );
}

export function intersectOriginPatterns(a: readonly string[], b: readonly string[]): string[] {
  const coveredByB = a.filter((pattern) => b.some((other) => covers(other, pattern)));
  const coveredByA = b.filter((pattern) => a.some((other) => covers(other, pattern)));
  return [...new Set([...coveredByB, ...coveredByA])];
}

function covers(pattern: string, candidate: string): boolean {
  return (
    pattern === candidate ||
    matchesOriginPattern(
      candidate.includes(WILDCARD) ? candidate : normalizeOrigin(candidate),
      pattern,
    )
  );
}

function normalizeOrigin(value: string): string {
  return new URL(value).origin;
}
