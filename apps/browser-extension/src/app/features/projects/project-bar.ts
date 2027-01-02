import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Icon } from '../../shared/icon';
import { ConversationStore } from '../chat/conversation-store';
import { ProjectStore } from './project-store';

@Component({
  selector: 'irtiqa-project-bar',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[hidden]': '!visible()' },
  template: `
    <irtiqa-icon name="folder" [size]="15" />
    @if (conversation.started()) {
      <strong [title]="active()?.directory ?? ''">{{ active()?.name ?? 'No project' }}</strong>
      @if (active()?.branch; as branch) {
        <span class="branch" [title]="branch">{{ branch }}</span>
      }
      <irtiqa-icon
        class="locked"
        name="lock"
        [size]="13"
        title="Start a new conversation to use another project"
      />
    } @else {
      <select
        aria-label="Project for this conversation"
        [title]="active()?.directory ?? ''"
        (mousedown)="projects.refresh()"
        (change)="choose($event)"
      >
        <option value="" [selected]="!active()">No project</option>
        @for (project of projects.options(); track project.directory) {
          <option
            [value]="project.directory"
            [title]="project.directory"
            [selected]="active()?.directory === project.directory"
          >
            {{ project.name }}{{ project.branch ? ' · ' + project.branch : '' }}
          </option>
        }
      </select>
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
      color: var(--text-muted);
      font-size: 12.5px;
    }
    :host([hidden]) {
      display: none;
    }
    strong {
      overflow: hidden;
      color: var(--text);
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .branch {
      overflow: hidden;
      min-width: 0;
      padding: 1px 7px;
      border-radius: 4px;
      background: var(--surface-muted);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .locked {
      margin-left: auto;
    }
    select {
      flex: 1;
      min-width: 0;
      height: 28px;
      margin-left: -4px;
      border: 0;
      border-radius: var(--radius-small);
      background: var(--surface);
      color: var(--text);
      text-overflow: ellipsis;
    }
  `,
})
export class ProjectBar {
  protected readonly projects = inject(ProjectStore);
  protected readonly conversation = inject(ConversationStore);
  protected readonly active = this.conversation.project;
  protected readonly visible = computed(
    () => this.active() !== undefined || this.projects.options().length > 0,
  );

  protected choose(event: Event): void {
    this.projects.prefer((event.target as HTMLSelectElement).value);
  }
}
