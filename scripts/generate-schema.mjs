import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { root } from './paths.mjs';

const supportedByChrome = ['type', 'enum', 'items', 'properties', 'description'];

export async function generateSchemas() {
  const { outputFiles } = await build({
    stdin: {
      contents: `
        import { z } from 'zod';
        import { managedConfigurationSchema } from './packages/configuration/src/index.ts';
        export default z.toJSONSchema(managedConfigurationSchema);
      `,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    nodePaths: [join(root, 'packages/configuration/node_modules')],
  });
  const source = Buffer.from(outputFiles[0].contents).toString('base64');
  const { default: schema } = await import(`data:text/javascript;base64,${source}`);

  await writeFile(
    join(root, 'config/configuration.schema.json'),
    `${JSON.stringify({ title: 'Company configuration', ...schema }, null, 2)}\n`,
  );
  return { managedSchema: toChromeSchema(schema) };
}

function toChromeSchema(schema) {
  const entries = Object.entries(schema).filter(([key]) => supportedByChrome.includes(key));
  return Object.fromEntries(
    entries.map(([key, value]) => {
      if (key === 'properties') {
        return [
          key,
          Object.fromEntries(
            Object.entries(value).map(([name, child]) => [name, toChromeSchema(child)]),
          ),
        ];
      }
      return [key, key === 'items' ? toChromeSchema(value) : value];
    }),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await generateSchemas();
}
