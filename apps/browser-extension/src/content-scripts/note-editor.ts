const keyboardEvents = ['keydown', 'keyup', 'keypress', 'input', 'paste'] as const;

interface NoteEditorActions {
  save: (text: string) => void;
  cancel: () => void;
}

export class NoteEditor {
  readonly element = document.createElement('div');
  private readonly field = document.createElement('textarea');

  constructor(
    text: string,
    maxLength: number,
    private readonly actions: NoteEditorActions,
  ) {
    this.element.className = 'editor';
    this.field.value = text;
    this.field.maxLength = maxLength;
    this.field.placeholder = 'What should change here?';
    this.field.setAttribute('aria-label', 'Note');
    this.field.addEventListener('keydown', (event) => this.onKeydown(event));

    const footer = document.createElement('footer');
    footer.append(
      createButton('Cancel', '', () => this.actions.cancel()),
      createButton('Save note', 'save', () => this.save()),
    );
    this.element.append(this.field, footer);
    for (const type of keyboardEvents) {
      this.element.addEventListener(type, (event) => event.stopPropagation());
    }
  }

  focus(): void {
    this.field.focus();
  }

  private onKeydown(event: KeyboardEvent): void {
    if (!event.isTrusted || event.isComposing) {
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.save();
    }
    if (event.key === 'Escape') {
      this.actions.cancel();
    }
  }

  private save(): void {
    this.actions.save(this.field.value.trim());
  }
}

function createButton(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', (event) => {
    if (event.isTrusted) {
      onClick();
    }
  });
  return button;
}
