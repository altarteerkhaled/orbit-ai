import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { ElementNote } from '@irtiqa/messaging-protocol';
import { Icon } from '../../shared/icon';

@Component({
  selector: 'irtiqa-note-list',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol>
      @for (note of notes(); track $index) {
        <li>
          <span class="number">{{ $index + 1 }}</span>
          <div>
            <strong [title]="note.element.selector">{{ describe(note) }}</strong>
            @if (note.text; as text) {
              <p>{{ text }}</p>
            } @else if (editable()) {
              <small>Select its icon on the page to add a note.</small>
            }
          </div>
          @if (editable()) {
            <button
              type="button"
              class="icon-button"
              [attr.aria-label]="'Remove component ' + ($index + 1)"
              (click)="removed.emit($index)"
            >
              <irtiqa-icon name="close" [size]="14" />
            </button>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    ol {
      display: grid;
      gap: 6px;
      max-height: 190px;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 20px minmax(0, 1fr) auto;
      gap: 8px;
      padding: 7px 6px 7px 8px;
      border: 1px solid var(--border);
      border-radius: var(--radius-small);
      background: var(--surface);
      font-size: 13px;
    }
    .number {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: var(--primary);
      color: #fff;
      font-size: 12px;
      font-weight: 700;
      line-height: 20px;
      text-align: center;
    }
    p {
      margin: 0;
      overflow-wrap: anywhere;
    }
    strong {
      display: block;
      font-weight: 600;
    }
    strong,
    small {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    small {
      color: var(--text-muted);
      font-size: 12px;
    }
    .icon-button {
      width: 24px;
      height: 24px;
    }
  `,
})
export class NoteList {
  readonly notes = input.required<readonly ElementNote[]>();
  readonly editable = input(false);
  readonly removed = output<number>();

  protected describe({ element }: ElementNote): string {
    const type = element.role ?? element.tagName;
    const label = element.label ?? element.text;
    return label ? `${label} (${type})` : type;
  }
}
