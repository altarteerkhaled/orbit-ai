import {
  applyManagedConfiguration,
  type Configuration,
  defaultConfiguration,
  managedConfigurationSchema,
} from '@orbit/configuration';
import { OrbitError } from '@orbit/shared-types';

export async function loadManagedConfiguration(): Promise<Configuration | undefined> {
  const stored = await chrome.storage.managed.get().catch(() => ({}));
  if (Object.keys(stored).length === 0) {
    return undefined;
  }
  const parsed = managedConfigurationSchema.safeParse(stored);
  if (!parsed.success) {
    throw new OrbitError('INVALID_CONFIGURATION');
  }
  return applyManagedConfiguration(defaultConfiguration, parsed.data);
}
