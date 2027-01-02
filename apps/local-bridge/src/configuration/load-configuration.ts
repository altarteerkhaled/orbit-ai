import { existsSync } from 'node:fs';
import { open, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  applyManagedConfiguration,
  type Configuration,
  defaultConfiguration,
  expandHome,
  managedConfigurationSchema,
} from '@irtiqa/configuration';
import { IrtiqaError, type PolicySource } from '@irtiqa/shared-types';
import { isWindows } from '@irtiqa/shared-types/node';

const WRITABLE_BY_OTHERS = 0o022;

export interface ConfigurationPaths {
  administrator: string;
  development: string;
}

export interface LoadedConfiguration {
  configuration: Configuration;
  source: PolicySource;
}

export const configurationPaths: ConfigurationPaths = {
  administrator: administratorPath(administratorFile('irtiqa'), administratorFile('orbit-ai')),
  development: join(homedir(), '.config/irtiqa/config.json'),
};

function administratorFile(folder: string): string {
  return isWindows
    ? join(process.env['ProgramW6432'] ?? 'C:\\Program Files', folder, 'config.json')
    : `/etc/${folder}/config.json`;
}

/** A company file deployed before the product was renamed must stay in force. */
export function administratorPath(current: string, previous: string): string {
  return !existsSync(current) && existsSync(previous) ? previous : current;
}

export async function loadConfiguration(
  paths: ConfigurationPaths = configurationPaths,
  administratorUid = 0,
): Promise<LoadedConfiguration> {
  try {
    if (await exists(paths.administrator)) {
      await assertProtected(paths.administrator, administratorUid);
      return { configuration: await read(paths.administrator), source: 'administrator' };
    }
    return { configuration: await read(paths.development), source: 'development' };
  } catch {
    throw new IrtiqaError('INVALID_CONFIGURATION');
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}

async function assertProtected(path: string, ownerUid: number): Promise<void> {
  if (isWindows) {
    return assertNotWritable(path);
  }
  const { uid, mode } = await stat(path);
  if (uid !== ownerUid || (mode & WRITABLE_BY_OTHERS) !== 0) {
    throw new IrtiqaError('INVALID_CONFIGURATION');
  }
}

/** Windows has no owner or mode to check, so the file must refuse to open for writing. */
export async function assertNotWritable(path: string): Promise<void> {
  try {
    await (await open(path, 'r+')).close();
  } catch (error) {
    if (['EACCES', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) {
      return;
    }
    throw error;
  }
  throw new IrtiqaError('INVALID_CONFIGURATION');
}

async function read(path: string): Promise<Configuration> {
  const managed = managedConfigurationSchema.parse(JSON.parse(await readFile(path, 'utf8')));
  return expandHome(applyManagedConfiguration(defaultConfiguration, managed), homedir());
}
