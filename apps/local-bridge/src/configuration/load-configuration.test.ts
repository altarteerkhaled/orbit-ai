import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type ConfigurationPaths, loadConfiguration } from './load-configuration';

const uid = process.getuid!();
let directory: string;
let paths: ConfigurationPaths;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'orbit-config-'));
  paths = { administrator: join(directory, 'admin.json'), development: join(directory, 'dev.json') };
});
afterEach(() => rm(directory, { recursive: true }));

const write = async (path: string, content: unknown, mode = 0o644) => {
  await writeFile(path, JSON.stringify(content));
  await chmod(path, mode);
};

describe('bridge configuration', () => {
  it('prefers the administrator file', async () => {
    await write(paths.administrator, { browser: { allowScroll: false } });
    await write(paths.development, { browser: { allowScroll: true } });
    const { configuration, source } = await loadConfiguration(paths, uid);
    expect(source).toBe('administrator');
    expect(configuration.browser.allowScroll).toBe(false);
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

  it('fails closed when no configuration exists', async () => {
    await expect(loadConfiguration(paths, uid)).rejects.toThrow();
  });
});
