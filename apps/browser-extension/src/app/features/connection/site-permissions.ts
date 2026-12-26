import { inject, Injectable } from '@angular/core';
import { ExtensionGateway } from '../../core/extension-gateway';
import { toMatchPattern } from '../../../contracts/match-pattern';

@Injectable({ providedIn: 'root' })
export class SitePermissions {
  private readonly gateway = inject(ExtensionGateway);

  request(): void {
    const { url } = this.gateway.page();
    const allowed = this.gateway.connection().policy?.browser.allowedOrigins ?? [];
    const origins = (url ? [url] : allowed).map(toMatchPattern);
    void chrome.permissions.request({ origins });
  }
}
