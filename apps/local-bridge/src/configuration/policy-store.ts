import { type Configuration, disableFeatures, type FeatureName } from '@irtiqa/configuration';
import { IrtiqaError } from '@irtiqa/shared-types';

export class PolicyStore {
  private administrator?: Configuration;
  private effective?: Configuration;

  get current(): Configuration {
    if (!this.effective) {
      throw new IrtiqaError('INVALID_CONFIGURATION');
    }
    return this.effective;
  }

  load(configuration: Configuration): void {
    this.administrator = configuration;
    this.effective = configuration;
  }

  applyUserRestrictions(disabledFeatures: readonly FeatureName[]): void {
    if (this.administrator) {
      this.effective = disableFeatures(this.administrator, disabledFeatures);
    }
  }
}
