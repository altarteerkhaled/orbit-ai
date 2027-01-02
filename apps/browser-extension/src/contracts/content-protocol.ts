import type { Configuration } from '@irtiqa/configuration';
import type { BrowserAction, ElementContext, PageTarget } from '@irtiqa/messaging-protocol';

export type DataCollection = Configuration['dataCollection'];

export interface PageActivity {
  name: string;
  accentColor: string;
  text: string;
  waiting: boolean;
}

export interface NotePin {
  id: string;
  number: number;
  ref: string;
  selector: string;
  text?: string;
}

export type ContentCommand =
  | { type: 'startInspection'; accentColor: string; dataCollection: DataCollection }
  | { type: 'stopInspection' }
  | { type: 'showActivity'; activity: PageActivity }
  | { type: 'hideActivity' }
  | { type: 'showPins'; pins: NotePin[]; accentColor: string }
  | { type: 'moveCursor'; ref: string }
  | { type: 'describeElement'; ref: string; dataCollection: DataCollection }
  | {
      type: 'performAction';
      action: BrowserAction;
      expectedFingerprint?: string;
      dataCollection: DataCollection;
    };

export type ContentEvent =
  | { type: 'elementSelected'; element: ElementContext }
  | { type: 'inspectionCancelled' }
  | { type: 'noteWritten'; id: string; text: string }
  | { type: 'stopRequested' };

export type ElementTarget = NonNullable<PageTarget['element']>;
