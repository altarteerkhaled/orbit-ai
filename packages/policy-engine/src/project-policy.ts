import { type Configuration, isProjectAllowed } from '@orbit/configuration';
import { OrbitError } from '@orbit/shared-types';

export function assertProjectAllowed(configuration: Configuration, directory: string): void {
  if (!configuration.features.sourceCodeAccess) {
    throw new OrbitError('FEATURE_DISABLED');
  }
  if (!isProjectAllowed(configuration, directory)) {
    throw new OrbitError('PROJECT_UNAVAILABLE');
  }
}
