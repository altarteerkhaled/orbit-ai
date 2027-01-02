import { realpath } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { SyncHookJSONOutput } from '@anthropic-ai/claude-agent-sdk';
import { type BridgeMessageDraft, browserToolNames } from '@irtiqa/messaging-protocol';
import { IrtiqaError, toErrorDetails } from '@irtiqa/shared-types';
import { isWindows } from '@irtiqa/shared-types/node';
import type { ApprovalService } from '../approvals/approval-service';
import type { PolicyStore } from '../configuration/policy-store';
import type { SendToExtension } from '../native-messaging/native-channel';
import type { Task } from '../sessions/task-registry';
import type { ConversationOptions } from './claude-client';

const MAX_DETAIL_LENGTH = 20_000;
const readTools = new Set(['Read', 'Grep', 'Glob']);
const writeTools = new Set(['Edit', 'Write']);
const sensitiveFile = /^\.env(\..*)?$|\.(pem|key|p12|pfx|jks)$|^id_(rsa|ed25519|ecdsa)$/i;
const protectedDirectories = new Set(['.git', '.claude', 'node_modules']);

type ToolInput = Record<string, unknown>;
type ActivityStatus = Extract<
  BridgeMessageDraft,
  { type: 'ACTIVITY_UPDATE' }
>['payload']['status'];

export class SourceCodeGuard {
  private readonly approvedChanges = new Map<string, (status: ActivityStatus) => void>();

  constructor(
    private readonly policy: PolicyStore,
    private readonly approvals: ApprovalService,
    private readonly send: SendToExtension,
  ) {}

  async inspect(
    tool: string,
    input: unknown,
    toolUseId: string,
    { project, currentTask }: ConversationOptions,
  ): Promise<SyncHookJSONOutput> {
    if (isBrowserTool(tool)) {
      return {};
    }
    try {
      const task = currentTask();
      if (!project || !task || !(readTools.has(tool) || writeTools.has(tool))) {
        throw new IrtiqaError('FEATURE_DISABLED');
      }
      const path = await resolveWithin(project.directory, input as ToolInput);
      if (writeTools.has(tool)) {
        await this.authorizeChange(
          task,
          relative(await realpath(project.directory), path),
          input as ToolInput,
          toolUseId,
        );
      }
      return decision('allow');
    } catch (error) {
      return decision('deny', toErrorDetails(error).message);
    }
  }

  complete(toolUseId: string, status: 'succeeded' | 'failed'): void {
    this.approvedChanges.get(toolUseId)?.(status);
    this.approvedChanges.delete(toolUseId);
  }

  private async authorizeChange(
    task: Task,
    path: string,
    input: ToolInput,
    toolUseId: string,
  ): Promise<void> {
    const { features, approvals } = this.policy.current;
    if (!features.sourceCodeAccess || !features.sourceCodeEditing) {
      throw new IrtiqaError('FEATURE_DISABLED');
    }
    if (path.split(sep).some((segment) => protectedDirectories.has(segment.toLowerCase()))) {
      throw new IrtiqaError('PROJECT_UNAVAILABLE', 'This directory is protected.');
    }
    const requestId = crypto.randomUUID();
    const report = (status: ActivityStatus, error?: unknown) =>
      this.send({
        type: 'ACTIVITY_UPDATE',
        ...task.context,
        requestId,
        payload: {
          tool: 'source_code',
          status,
          summary: `Change source file: ${path}`,
          ...(error !== undefined && { error: toErrorDetails(error) }),
        },
      });

    const trusted = approvals.sourceCodeChanges === 'notRequired' && !task.suspicious;
    if (trusted || task.autoMode) {
      report('running');
      this.approvedChanges.set(toolUseId, report);
      return;
    }
    report('awaitingApproval');
    try {
      await this.approvals.request(task, requestId, {
        kind: 'sourceCodeChange',
        action: 'Change source file',
        target: path,
        detail: describeChange(input),
      });
      report('running');
      this.approvedChanges.set(toolUseId, report);
    } catch (error) {
      report('failed', error);
      throw error;
    }
  }
}

function isBrowserTool(tool: string): boolean {
  return browserToolNames.some((name) => tool === `mcp__irtiqa-browser__${name}`);
}

function decision(permissionDecision: 'allow' | 'deny', reason?: string): SyncHookJSONOutput {
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision,
      ...(reason && { permissionDecisionReason: reason }),
    },
  };
}

export async function resolveWithin(projectDirectory: string, input: ToolInput): Promise<string> {
  const pattern = typeof input['pattern'] === 'string' ? input['pattern'] : '';
  const isGlob = input['file_path'] === undefined && !('output_mode' in input);
  if (isGlob && (isAbsolute(pattern) || pattern.split(/[\\/]/).includes('..'))) {
    throw new IrtiqaError('OUTSIDE_PROJECT');
  }
  if (isWindows && isGlob && isAmbiguousWindowsPath(pattern)) {
    throw new IrtiqaError('OUTSIDE_PROJECT');
  }
  const requested = input['file_path'] ?? input['path'] ?? projectDirectory;
  if (typeof requested !== 'string') {
    throw new IrtiqaError('PROJECT_UNAVAILABLE');
  }
  if (isWindows && isAmbiguousWindowsPath(requested)) {
    throw new IrtiqaError('OUTSIDE_PROJECT');
  }
  const root = await realpath(projectDirectory);
  const path = await realpathOfNearestAncestor(resolve(projectDirectory, requested));
  const fromRoot = relative(root, path);
  if (fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot)) {
    throw new IrtiqaError('OUTSIDE_PROJECT');
  }
  if (sensitiveFile.test(basename(path))) {
    throw new IrtiqaError('SENSITIVE_FIELD', 'This file may contain credentials.');
  }
  return path;
}

/**
 * Finds Windows spellings that could reach another file than the one checked: network and device
 * paths, drive-relative paths, alternate data streams, and names ending in a dot or space.
 * Must run before the path is resolved, because opening a network path sends the user's credentials.
 */
export function isAmbiguousWindowsPath(path: string): boolean {
  const withoutDrive = path.replace(/^[A-Za-z]:(?=[\\/])/, '');
  return (
    /^[\\/]{2}/.test(path) ||
    withoutDrive.includes(':') ||
    withoutDrive
      .split(/[\\/]/)
      .some((segment) => segment !== '.' && segment !== '..' && /[. ]$/.test(segment))
  );
}

async function realpathOfNearestAncestor(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch {
    const parent = dirname(path);
    return parent === path ? path : join(await realpathOfNearestAncestor(parent), basename(path));
  }
}

function describeChange(input: ToolInput): string {
  const { old_string: before, new_string: after, content } = input;
  const change =
    typeof content === 'string'
      ? prefixLines('+', content)
      : `${prefixLines('-', String(before ?? ''))}\n${prefixLines('+', String(after ?? ''))}`;
  return change.length > MAX_DETAIL_LENGTH
    ? `${change.slice(0, MAX_DETAIL_LENGTH)}\n… preview shortened`
    : change;
}

function prefixLines(prefix: string, text: string): string {
  return text
    .split('\n')
    .map((line) => `${prefix} ${line}`)
    .join('\n');
}
