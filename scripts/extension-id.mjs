import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { extensionSource } from './paths.mjs';

export async function extensionId() {
  const { key } = JSON.parse(await readFile(join(extensionSource, 'manifest.json'), 'utf8'));
  const digest = createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex');
  return digest
    .slice(0, 32)
    .replace(/./g, (character) => String.fromCharCode(97 + Number.parseInt(character, 16)));
}
