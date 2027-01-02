import { captureResult } from '@irtiqa/shared-types';
import type { ContentCommand, ContentEvent } from '../contracts/content-protocol';
import { ActivityOverlay } from './activity-overlay';
import { ElementInspector } from './element-inspector';
import { elementFor } from './element-registry';
import { NotePins } from './note-pins';
import { describeTarget, performAction } from './page-actions';

declare global {
  var irtiqaContentScriptLoaded: boolean | undefined;
}

if (!globalThis.irtiqaContentScriptLoaded) {
  globalThis.irtiqaContentScriptLoaded = true;
  const notify = (event: ContentEvent) => void chrome.runtime.sendMessage(event);
  const inspector = new ElementInspector(notify);
  const overlay = new ActivityOverlay(() => notify({ type: 'stopRequested' }));
  const pins = new NotePins((id, text) => notify({ type: 'noteWritten', id, text }));

  const execute = (command: ContentCommand): unknown => {
    switch (command.type) {
      case 'startInspection':
        return inspector.start(command.accentColor, command.dataCollection);
      case 'stopInspection':
        return inspector.stop();
      case 'showActivity':
        return overlay.show(command.activity);
      case 'hideActivity':
        return overlay.hide();
      case 'showPins':
        return pins.show(command.pins, command.accentColor);
      case 'moveCursor':
        return overlay.moveTo(elementFor(command.ref));
      case 'describeElement':
        void overlay.moveTo(elementFor(command.ref));
        return describeTarget(command.ref, command.dataCollection);
      case 'performAction': {
        const { action, dataCollection, expectedFingerprint } = command;
        if (action.tool === 'browser_click') {
          overlay.press(elementFor(action.input.ref));
        }
        return performAction(action, dataCollection, expectedFingerprint);
      }
    }
  };

  chrome.runtime.onMessage.addListener((command: ContentCommand, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.tab) {
      return false;
    }
    void captureResult(() => execute(command)).then(respond);
    return true;
  });
}
