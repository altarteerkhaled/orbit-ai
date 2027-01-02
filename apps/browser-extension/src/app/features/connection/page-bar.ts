import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ExtensionGateway } from '../../core/extension-gateway';
import { Icon } from '../../shared/icon';
import { SitePermissions } from './site-permissions';

@Component({
  selector: 'irtiqa-page-bar',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[hidden]': 'page().access === "none"' },
  template: `
    @switch (page().access) {
      @case ('allowed') {
        <irtiqa-icon name="globe" [size]="15" />
        <span>{{ host() }}</span>
      }
      @case ('blocked') {
        <irtiqa-icon name="lock" [size]="15" />
        <span>This page is not an approved website</span>
      }
      @case ('permissionRequired') {
        <irtiqa-icon name="lock" [size]="15" />
        <span>{{ host() || 'Approved websites' }} need your permission</span>
        <button type="button" class="button" (click)="permissions.request()">Allow access</button>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 36px;
      padding: 4px 16px;
      border-bottom: 1px solid var(--border);
      background: var(--surface-muted);
      color: var(--text-muted);
      font-size: 12.5px;
    }
    :host([hidden]) {
      display: none;
    }
    span {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .button {
      min-height: 26px;
      padding: 0 10px;
      color: var(--primary);
      font-size: 12px;
    }
  `,
})
export class PageBar {
  protected readonly permissions = inject(SitePermissions);
  protected readonly page = inject(ExtensionGateway).page;
  protected readonly host = computed(() => {
    const { url } = this.page();
    return url ? new URL(url).host : '';
  });
}
