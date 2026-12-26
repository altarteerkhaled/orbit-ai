import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from './paths.mjs';

const pages = {
  '/': 'index.html',
  '/reports': 'reports.html',
  '/settings': 'settings.html',
  '/demo.css': 'demo.css',
};

export function startDemo(port = 4200) {
  const server = createServer(async (request, response) => {
    const file = pages[new URL(request.url, 'http://localhost').pathname];
    if (!file) {
      response.writeHead(404).end('Not found');
      return;
    }
    const type = file.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8';
    response
      .writeHead(200, { 'content-type': type })
      .end(await readFile(join(root, 'tests/fixtures/demo', file)));
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, 'localhost', () => resolve(server));
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await startDemo();
  console.log('Demo running at http://localhost:4200');
}
