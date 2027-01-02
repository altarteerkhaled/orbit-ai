import { IrtiqaError } from '@irtiqa/shared-types';

const refs = new WeakMap<Element, string>();
const elements = new Map<string, WeakRef<Element>>();
let nextId = 1;

export function refFor(element: Element): string {
  const existing = refs.get(element);
  if (existing) {
    return existing;
  }
  const ref = `e${nextId++}`;
  refs.set(element, ref);
  elements.set(ref, new WeakRef(element));
  return ref;
}

export function elementFor(ref: string): Element {
  const element = elements.get(ref)?.deref();
  if (!element?.isConnected) {
    elements.delete(ref);
    throw new IrtiqaError('ELEMENT_NOT_FOUND');
  }
  return element;
}
