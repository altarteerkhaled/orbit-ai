import { IrtiqaError } from '@irtiqa/shared-types';

const NAVIGATION_TIMEOUT_MS = 15_000;
const NAVIGATION_START_MS = 400;

export function waitForNavigation(tabId: number): Promise<void> {
  return observeNavigation(tabId, { startWithinMs: NAVIGATION_TIMEOUT_MS, required: true });
}

export function waitForPossibleNavigation(tabId: number): Promise<void> {
  return observeNavigation(tabId, { startWithinMs: NAVIGATION_START_MS, required: false });
}

function observeNavigation(
  tabId: number,
  { startWithinMs, required }: { startWithinMs: number; required: boolean },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (complete: () => void) => {
      clearTimeout(startTimer);
      clearTimeout(finishTimer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      complete();
    };
    const timedOut = () => finish(() => reject(new IrtiqaError('TIMEOUT', 'The page did not load.')));
    const startTimer = setTimeout(
      () => (required ? timedOut() : finish(resolve)),
      startWithinMs,
    );
    const finishTimer = setTimeout(timedOut, NAVIGATION_TIMEOUT_MS);

    const onUpdated = (updatedTabId: number, { status }: { status?: string }) => {
      if (updatedTabId !== tabId) {
        return;
      }
      if (status === 'loading') {
        clearTimeout(startTimer);
      }
      if (status === 'complete') {
        finish(resolve);
      }
    };
    const onRemoved = (removedTabId: number) => {
      if (removedTabId === tabId) {
        finish(() => reject(new IrtiqaError('TAB_CLOSED')));
      }
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
  });
}
