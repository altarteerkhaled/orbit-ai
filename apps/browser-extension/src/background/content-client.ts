import { IrtiqaError, type Result } from '@irtiqa/shared-types';
import type { ContentCommand } from '../contracts/content-protocol';

export async function injectContentScript(tabId: number): Promise<string> {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
    if (injection?.documentId) {
      return injection.documentId;
    }
  } catch {
    throw new IrtiqaError('SITE_ACCESS_REQUIRED', 'Chrome does not allow access to this page.');
  }
  throw new IrtiqaError('PAGE_CHANGED');
}

export async function sendToPage<T>(
  tabId: number,
  documentId: string,
  command: ContentCommand,
): Promise<T> {
  const response = await chrome.tabs
    .sendMessage<ContentCommand, Result<T>>(tabId, command, { documentId })
    .catch(() => {
      throw new IrtiqaError('PAGE_CHANGED');
    });
  if (!response.ok) {
    throw new IrtiqaError(response.error.code, response.error.message);
  }
  return response.value;
}
