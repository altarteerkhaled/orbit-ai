import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { administratorPath, assertNotWritable, type ConfigurationPaths, loadConfiguration } from './load-configuration';

const uid = process.getuid?.() ?? 0;
let directory: string;
let paths: ConfigurationPaths;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'irtiqa-config-'));
  paths = { administrator: join(directory, 'admin.json'), development: join(directory, 'dev.json') };
});
afterEach(() => rm(directory, { recursive: true }));

const write = async (path: string, content: unknown, mode = 0o644) => {
  await writeFile(path, JSON.stringify(content));
  await chmod(path, mode);
};

describe.skipIf(process.platform === 'win32')('bridge configuration', () => {
  it('prefers the administrator file', async () => {
    await write(paths.administrator, { browser: { allowScroll: false } });
    await write(paths.development, { browser: { allowScroll: true } });
    const { configuration, source } = await loadConfiguration(paths, uid);
    expect(source).toBe('administrator');
    expect(configuration.browser.allowScroll).toBe(false);
  });

  it('keeps a company file from before the rename in force', async () => {
    const previous = join(directory, 'previous.json');
    expect(administratorPath(paths.administrator, previous)).toBe(paths.administrator);
    await write(previous, {});
    expect(administratorPath(paths.administrator, previous)).toBe(previous);
    await write(paths.administrator, {});
    expect(administratorPath(paths.administrator, previous)).toBe(paths.administrator);
  });

  it('fails closed when the administrator file is unprotected, foreign or invalid', async () => {
    await write(paths.development, {});
    await write(paths.administrator, {}, 0o666);
    await expect(loadConfiguration(paths, uid)).rejects.toMatchObject({
      code: 'INVALID_CONFIGURATION',
    });
    await write(paths.administrator, {}, 0o644);
    await expect(loadConfiguration(paths, uid + 1)).rejects.toThrow();
    await write(paths.administrator, { features: { chat: 'yes' } });
    await expect(loadConfiguration(paths, uid)).rejects.toThrow();
  });

  it.skipIf(uid === 0)('accepts only a file the user cannot write on Windows', async () => {
    await write(paths.administrator, {}, 0o444);
    await expect(assertNotWritable(paths.administrator)).resolves.toBeUndefined();
    await write(paths.development, {}, 0o644);
    await expect(assertNotWritable(paths.development)).rejects.toMatchObject({
      code: 'INVALID_CONFIGURATION',
    });
  });

  it('fails closed when no configuration exists', async () => {
    await expect(loadConfiguration(paths, uid)).rejects.toThrow();
  });
});
