import { readdir, rename, rmdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = import.meta.dirname;
const output = resolve(root, 'dist');
const client = resolve(output, 'client');

// Publish the generated browser files from dist as the Vercel service root.
for (const entry of await readdir(client)) {
  await rename(resolve(client, entry), resolve(output, entry));
}
await rmdir(client);
