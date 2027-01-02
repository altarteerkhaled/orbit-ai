import {
  applyManagedConfiguration,
  type Configuration,
  defaultConfiguration,
  managedConfigurationSchema,
} from '@irtiqa/configuration';
import { IrtiqaError } from '@irtiqa/shared-types';

export async function loadManagedConfiguration(): Promise<Configuration | undefined> {
  const stored = await chrome.storage.managed.get().catch(() => ({}));
  if (Object.keys(stored).length === 0) {
    return undefined;
  }
  const parsed = managedConfigurationSchema.safeParse(stored);
  if (!parsed.success) {
    throw new IrtiqaError('INVALID_CONFIGURATION');
  }
  return applyManagedConfiguration(defaultConfiguration, parsed.data);
}
