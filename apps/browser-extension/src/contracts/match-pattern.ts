export function toMatchPattern(origin: string): string {
  const [, scheme, host] = /^(https?):\/\/([^/:]+)/.exec(origin) ?? [];
  return `${scheme}://${host}/*`;
}
