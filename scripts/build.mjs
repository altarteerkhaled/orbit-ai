import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';
import { bridgeOutput, extensionOutput, extensionSource, root } from './paths.mjs';
import { generateSchemas } from './generate-schema.mjs';

const shared = { bundle: true, minify: false, legalComments: 'none', logLevel: 'warning' };
const browserBundle = { ...shared, platform: 'browser', target: 'chrome120' };
const nodeBundle = {
  ...shared,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  banner: {
    js: "import { createRequire as irtiqaRequire } from 'node:module'; const require = irtiqaRequire(import.meta.url);",
  },
};

const { managedSchema } = await generateSchemas();

execFileSync(process.execPath, [join(root, 'node_modules/@angular/cli/bin/ng.js'), 'build'], {
  cwd: extensionSource,
  stdio: 'inherit',
});

await Promise.all([
  build({
    ...browserBundle,
    format: 'esm',
    entryPoints: [join(extensionSource, 'src/background/main.ts')],
    outfile: join(extensionOutput, 'background.js'),
  }),
  build({
    ...browserBundle,
    format: 'iife',
    entryPoints: [join(extensionSource, 'src/content-scripts/main.ts')],
    outfile: join(extensionOutput, 'content.js'),
  }),
  build({
    ...nodeBundle,
    entryPoints: [join(root, 'apps/local-bridge/src/main.ts')],
    outfile: join(bridgeOutput, 'bridge.mjs'),
  }),
  build({
    ...nodeBundle,
    entryPoints: [join(root, 'apps/browser-mcp/src/server.ts')],
    outfile: join(bridgeOutput, 'browser-mcp.mjs'),
  }),
  writeManifest(),
  writeFile(join(extensionOutput, 'managed-schema.json'), JSON.stringify(managedSchema, null, 2)),
]);

async function writeManifest() {
  const manifest = JSON.parse(await readFile(join(extensionSource, 'manifest.json'), 'utf8'));
  const { application } = JSON.parse(
    await readFile(join(root, 'config/default.config.json'), 'utf8'),
  );
  manifest.name = application.name;
  manifest.action.default_title = `Open ${application.name}`;
  await writeFile(join(extensionOutput, 'manifest.json'), JSON.stringify(manifest, null, 2));
}
