// Removes local-only D1/simulation state created by cf / Vite (.cloudflare/state).
// Never touches remote Cloudflare resources. Requires explicit confirmation flag.
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stateDirs = [path.join(root, '.cloudflare', 'state'), path.join(root, '.wrangler', 'state')];

if (!process.argv.includes('--yes')) {
  console.error('Refusing to delete local state without --yes. Run: npm run db:reset:local -- --yes');
  process.exit(1);
}

for (const dir of stateDirs) {
  await rm(dir, { recursive: true, force: true });
}
console.log('Removed local .cloudflare/state. Run npm run dev (or npm run db:migrate:local) to recreate and migrate.');
