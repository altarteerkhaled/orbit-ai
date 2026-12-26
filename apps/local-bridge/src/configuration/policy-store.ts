import { type Configuration, disableFeatures, type FeatureName } from '@orbit/configuration';
import { OrbitError } from '@orbit/shared-types';

export class PolicyStore {
  private administrator?: Configuration;
  private effective?: Configuration;

  get current(): Configuration {
    if (!this.effective) {
      throw new OrbitError('INVALID_CONFIGURATION');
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
