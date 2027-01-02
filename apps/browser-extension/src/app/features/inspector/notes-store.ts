import { computed, effect, inject, Injectable, signal } from '@angular/core';
import {
  type ElementContext,
  type ElementNote,
  MAX_ELEMENT_NOTES,
  MAX_NOTE_LENGTH,
} from '@irtiqa/messaging-protocol';
import type { NotePin } from '../../../contracts/content-protocol';
import { ExtensionGateway } from '../../core/extension-gateway';

interface Selection extends ElementNote {
  id: string;
}

@Injectable({ providedIn: 'root' })
export class NotesStore {
  private readonly gateway = inject(ExtensionGateway);
  private readonly entries = signal<Selection[]>([]);
  private pinned = false;

  readonly selections = this.entries.asReadonly();
  readonly isFull = computed(() => this.entries().length >= MAX_ELEMENT_NOTES);
  readonly hasNote = computed(() => this.entries().some(({ text }) => text));

  constructor() {
    this.gateway.onPageEvent((event) => {
      switch (event.type) {
        case 'elementSelected':
          return this.add(event.element);
        case 'noteWritten':
          return this.write(event.id, event.text);
        case 'selectionInvalidated':
          return this.forgetReferences();
      }
    });
    effect(() => this.pinToPage());
  }

  remove(index: number): void {
    this.entries.update((entries) => entries.filter((_, position) => position !== index));
  }

  takeAll(): ElementNote[] {
    const notes = this.entries().map(({ element, text }) => ({ element, ...(text && { text }) }));
    this.entries.set([]);
    return notes;
  }

  private add(element: ElementContext): void {
    const isKnown = this.entries().some(
      (entry) => entry.element.ref === element.ref && entry.element.url === element.url,
    );
    if (!isKnown && !this.isFull()) {
      this.entries.update((entries) => [...entries, { id: crypto.randomUUID(), element }]);
    }
  }

  private write(id: string, text: string): void {
    const note = text.trim().slice(0, MAX_NOTE_LENGTH);
    this.entries.update((entries) =>
      entries.map((entry) => (entry.id === id ? { ...entry, text: note || undefined } : entry)),
    );
  }

  private forgetReferences(): void {
    this.entries.update((entries) =>
      entries.map((entry) => ({ ...entry, element: { ...entry.element, ref: '' } })),
    );
  }

  private pinToPage(): void {
    const { access, url } = this.gateway.page();
    const entries = this.entries();
    if (access !== 'allowed' || !url || (entries.length === 0 && !this.pinned)) {
      return;
    }
    const { origin, pathname } = new URL(url);
    const pins = entries.flatMap(({ id, element, text }, index): NotePin[] =>
      element.url === `${origin}${pathname}`
        ? [{ id, text, number: index + 1, ref: element.ref, selector: element.selector }]
        : [],
    );
    this.pinned = entries.length > 0;
    this.gateway.dispatch({ type: 'showPins', pins });
  }
}
