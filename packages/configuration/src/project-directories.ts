import type { Configuration } from './schema';

const windowsPath = /^[A-Za-z]:[\\/]/;

export function isProjectAllowed({ claude }: Configuration, directory: string): boolean {
  return (
    claude.allowedProjectDirectories.includes(directory) ||
    claude.projectRoots.some((root) => isDirectChild(root, directory))
  );
}

export function expandHome(configuration: Configuration, home: string): Configuration {
  const expand = (path: string) =>
    normalizeWindowsPath(/^~[\\/]/.test(path) ? `${home}${path.slice(1)}` : path);
  const { claude } = configuration;
  return {
    ...configuration,
    claude: {
      ...claude,
      allowedProjectDirectories: claude.allowedProjectDirectories.map(expand),
      projectRoots: claude.projectRoots.map(expand),
      projects: claude.projects.map((project) => ({
        ...project,
        directory: expand(project.directory),
      })),
    },
  };
}

/** Gives Windows paths one spelling, so that they can be compared as text. */
function normalizeWindowsPath(path: string): string {
  if (!windowsPath.test(path)) {
    return path;
  }
  const rest = path.slice(3).split(/[\\/]+/).filter(Boolean);
  return `${path.charAt(0).toUpperCase()}:\\${rest.join('\\')}`;
}

function isDirectChild(root: string, directory: string): boolean {
  const windows = windowsPath.test(root);
  const prefix = windows ? `${root.replace(/\\+$/, '')}\\` : `${root.replace(/\/+$/, '')}/`;
  const childName = windows ? /^[^.\\/:][^\\/:]*$/ : /^[^./][^/]*$/;
  return directory.startsWith(prefix) && childName.test(directory.slice(prefix.length));
}
