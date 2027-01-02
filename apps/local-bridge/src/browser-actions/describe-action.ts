import { type BrowserAction, browserTools, type PageTarget } from '@irtiqa/messaging-protocol';

interface ActionDescription {
  action: string;
  target: string;
  detail?: string;
}

export function describeAction(action: BrowserAction, page: PageTarget): ActionDescription {
  const title = browserTools[action.tool].title;
  const target = page.element?.description ?? (page.title || page.url);

  switch (action.tool) {
    case 'browser_navigate':
      return { action: title, target: action.input.url };
    case 'browser_type':
      return { action: title, target, detail: action.input.text };
    case 'browser_click':
      if (page.element?.submitsForm) {
        return { action: 'Submit form', target };
      }
      return page.element?.href
        ? { action: 'Open link', target, detail: page.element.href }
        : { action: title, target };
    default:
      return { action: title, target };
  }
}
