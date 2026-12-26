import type { Configuration } from './schema';

export function isProjectAllowed({ claude }: Configuration, directory: string): boolean {
  return (
    claude.allowedProjectDirectories.includes(directory) ||
    claude.projectRoots.some((root) => isDirectChild(root, directory))
  );
}

export function expandHome(configuration: Configuration, home: string): Configuration {
  const expand = (path: string) => (path.startsWith('~/') ? `${home}${path.slice(1)}` : path);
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

function isDirectChild(root: string, directory: string): boolean {
  const prefix = `${root.replace(/\/+$/, '')}/`;
  const name = directory.slice(prefix.length);
  return directory.startsWith(prefix) && /^[^./][^/]*$/.test(name);
}
