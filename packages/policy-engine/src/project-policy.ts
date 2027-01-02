import { type Configuration, isProjectAllowed } from '@irtiqa/configuration';
import { IrtiqaError } from '@irtiqa/shared-types';

export function assertProjectAllowed(configuration: Configuration, directory: string): void {
  if (!configuration.features.sourceCodeAccess) {
    throw new IrtiqaError('FEATURE_DISABLED');
  }
  if (!isProjectAllowed(configuration, directory)) {
    throw new IrtiqaError('PROJECT_UNAVAILABLE');
  }
}
