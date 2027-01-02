import { type UserPreferences, userPreferencesSchema } from '@irtiqa/configuration';
import { PREFERENCES_KEY } from '../contracts/panel-protocol';

export async function loadPreferences(): Promise<UserPreferences> {
  const stored = await chrome.storage.local.get(PREFERENCES_KEY);
  const parsed = userPreferencesSchema.safeParse(stored[PREFERENCES_KEY] ?? {});
  return parsed.success ? parsed.data : userPreferencesSchema.parse({});
}
