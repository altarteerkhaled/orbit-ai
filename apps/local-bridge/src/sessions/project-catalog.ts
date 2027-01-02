import { lstat, readdir, readFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import type { Project } from '@irtiqa/messaging-protocol';
import { assertProjectAllowed } from '@irtiqa/policy-engine';
import { IrtiqaError } from '@irtiqa/shared-types';
import type { PolicyStore } from '../configuration/policy-store';

export class ProjectCatalog {
  constructor(private readonly policy: PolicyStore) {}

  async list(): Promise<Project[]> {
    const { features, claude } = this.policy.current;
    if (!features.sourceCodeAccess) {
      return [];
    }
    const children = await Promise.all(claude.projectRoots.map(childDirectories));
    const candidates = new Set([...claude.allowedProjectDirectories, ...children.flat()]);
    const projects = await Promise.all([...candidates].map(describeProject));
    return projects
      .filter((project) => project !== undefined)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async require(directory: string): Promise<Project> {
    assertProjectAllowed(this.policy.current, directory);
    const project = await describeProject(directory);
    if (!project) {
      throw new IrtiqaError('PROJECT_UNAVAILABLE');
    }
    return project;
  }
}

async function childDirectories(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(({ name }) => join(root, name));
}

async function describeProject(directory: string): Promise<Project | undefined> {
  try {
    if (!(await lstat(directory)).isDirectory()) {
      return undefined;
    }
  } catch {
    return undefined;
  }
  const branch = await currentBranch(directory);
  return { directory, name: basename(directory), ...(branch && { branch }) };
}

async function currentBranch(directory: string): Promise<string | undefined> {
  try {
    const head = await readFile(join(await gitDirectory(directory), 'HEAD'), 'utf8');
    return /^ref: refs\/heads\/(.+)$/m.exec(head)?.[1] ?? head.trim().slice(0, 8);
  } catch {
    return undefined;
  }
}

async function gitDirectory(directory: string): Promise<string> {
  const path = join(directory, '.git');
  if ((await lstat(path)).isDirectory()) {
    return path;
  }
  const target = /^gitdir: (.+)$/m.exec(await readFile(path, 'utf8'))?.[1] ?? '';
  return resolve(directory, target);
}
