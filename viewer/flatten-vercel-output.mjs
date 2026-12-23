import { readdir, rename, rmdir } from 'node:fs/promises';
import { resolve } from 'node:path';

if (process.env.VERCEL !== '1') process.exit(0);

const root = import.meta.dirname;
const output = resolve(root, 'dist');
const client = resolve(output, 'client');
for (const entry of await readdir(client)) {
  await rename(resolve(client, entry), resolve(output, entry));
}
await rmdir(client);
