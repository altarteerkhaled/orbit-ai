import { beforeEach, describe, expect, it } from 'vitest';
import { collectElementContext, summarizeElement } from './element-context';
import { elementFor, refFor } from './element-registry';
import { describeTarget, performAction } from './page-actions';
import { isSensitiveField, redact, safeUrl } from './sensitive-data';

globalThis.CSS ??= { escape: (value: string) => value } as typeof CSS;

const collectAll = {
  elementHtml: true,
  elementText: true,
  elementCss: true,
  sensitiveDataRedaction: true,
};
const find = (selector: string) => document.querySelector(selector)!;

beforeEach(() => {
  document.body.innerHTML = `
    <form>
      <button class="submit-request" onclick="steal()" data-session="abc">Submit <b>Request</b></button>
      <input name="customer" value="Private Person" />
      <input name="login" type="password" value="hunter2" />
      <input name="cardNumber" value="4111111111111111" />
    </form>
    <a id="report" href="/report?token=secret-value#part">Report</a>
    <a id="script" href="javascript:void(0)">Menu</a>`;
});

describe('element context', () => {
  it('describes the element without scripts, custom data or field values', () => {
    const context = collectElementContext(find('form'), collectAll);
    expect(context.html).toContain('class="submit-request"');
    expect(JSON.stringify(context)).not.toMatch(/hunter2|Private Person|4111|steal|data-session/);
  });

  it('collects only what policy permits', () => {
    const context = collectElementContext(find('button'), {
      ...collectAll,
      elementHtml: false,
      elementText: false,
      elementCss: false,
    });
    expect(context).toMatchObject({ tagName: 'button', selector: 'button.submit-request' });
    expect(context).not.toHaveProperty('html');
    expect(context).not.toHaveProperty('text');
    expect(context).not.toHaveProperty('label');
    expect(context).not.toHaveProperty('styles');
  });

  it('strips query strings from links', () => {
    expect(collectElementContext(find('#report'), collectAll).html).not.toContain('secret-value');
    expect(safeUrl('https://example.com/a?token=1#b')).toBe('https://example.com/a');
  });

  it('marks sensitive fields', () => {
    expect(summarizeElement(find('[type=password]'), collectAll).sensitive).toBe(true);
    expect(isSensitiveField(find('[name=cardNumber]'))).toBe(true);
    expect(isSensitiveField(find('[name=customer]'))).toBe(false);
  });
});

describe('redaction', () => {
  it.each([
    'Bearer abc.def.ghi',
    'eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl',
    'sk-ant-1234567890abcdef',
    'password: correct-horse',
    '4111 1111 1111 1111',
  ])('removes %s', (secret) => {
    expect(redact(`before ${secret} after`, true)).toMatch(/^before .*\[redacted\] after$/);
  });

  it('keeps ordinary text', () => {
    const text = 'Request R-1001 was approved on 2026-12-25 for 1,250 AED';
    expect(redact(text, true)).toBe(text);
  });
});

describe('targets', () => {
  it('recognizes submissions from structure, not text', () => {
    expect(describeTarget(refFor(find('b')), collectAll).submitsForm).toBe(true);
    expect(describeTarget(refFor(find('#report')), collectAll).submitsForm).toBe(false);
  });

  it('reports link destinations', () => {
    expect(describeTarget(refFor(find('#report')), collectAll).href).toContain('/report');
    expect(describeTarget(refFor(find('#script')), collectAll).href).toBeUndefined();
  });

  it('fails for removed or changed elements', () => {
    const button = find('button');
    const ref = refFor(button);
    const { fingerprint } = describeTarget(ref, collectAll);
    button.textContent = 'Delete everything';
    expect(() =>
      performAction({ tool: 'browser_click', input: { ref } }, collectAll, fingerprint),
    ).toThrow('page changed');
    button.remove();
    expect(() => elementFor(ref)).toThrow('no longer exists');
  });
});
