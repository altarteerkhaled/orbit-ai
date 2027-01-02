import { findSuspiciousInstruction, textIn } from '@irtiqa/policy-engine';
import type { SendToExtension } from '../native-messaging/native-channel';
import type { Task } from '../sessions/task-registry';

export class ContentMonitor {
  constructor(private readonly send: SendToExtension) {}

  inspect(task: Task, pageContent: unknown): void {
    const excerpt = findSuspiciousInstruction(textIn(pageContent));
    if (excerpt && !task.suspicious) {
      task.suspicious = true;
      this.send({ type: 'SECURITY_WARNING', ...task.context, payload: { excerpt } });
    }
  }
}
