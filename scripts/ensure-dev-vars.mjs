// Creates .dev.vars for local development from the committed example when missing.
// .dev.vars is gitignored and is only read by the local Vite/Cloudflare dev server.
import { copyFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, '.dev.vars');
const example = path.join(root, '.dev.vars.example');

try {
  await access(target);
  console.log('[dev] .dev.vars present (local development configuration).');
} catch {
  await copyFile(example, target);
  console.log('[dev] Created .dev.vars from .dev.vars.example (local development only).');
}
