// Lightweight, dependency-free secret scan for committed project files.
// High-signal patterns only; it complements (does not replace) a dedicated secret scanner.
// Skips local-only state, dependencies, build output and gitignored env files.
import { readdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set([
  'node_modules', '.git', '.cloudflare', '.wrangler', 'dist', 'coverage',
  'test-results', 'playwright-report', '.terraform',
]);
const TEXT_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.jsonc', '.md', '.yml', '.yaml',
  '.sql', '.tf', '.hcl', '.example', '.html', '.css', '.svg', '.toml', '.txt', '.sh', '.ps1',
]);
const ALLOWED_FILENAMES = new Set(['LICENSE', '.gitignore', '.env.example', '.dev.vars.example']);

const RULES = [
  { name: 'private key block', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  { name: 'GitHub token', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b/ },
  { name: 'GitHub fine-grained token', regex: /\bgithub_pat_[A-Za-z0-9_]{50,}\b/ },
  { name: 'OpenAI-style secret key', regex: /\bsk-(?:proj-|live-)?[A-Za-z0-9_-]{24,}\b/ },
  { name: 'Stripe live key', regex: /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}\b/ },
  { name: 'AWS access key id', regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'Slack token', regex: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'assigned Cloudflare API token', regex: /\b(?:CLOUDFLARE_API_TOKEN|CF_API_TOKEN|TF_VAR_cloudflare_api_token)\s*[:=]\s*["']?[A-Za-z0-9_-]{30,}/ },
];

async function collect(dir, files) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await collect(full, files);
      continue;
    }
    if (entry.name === '.dev.vars' || entry.name === '.env' || entry.name === 'backend.tf') continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext) && !ALLOWED_FILENAMES.has(entry.name)) continue;
    files.push(full);
  }
}

const files = [];
await collect(root, files);
const findings = [];
for (const file of files) {
  const info = await stat(file);
  if (info.size > 512 * 1024) continue;
  const rel = path.relative(root, file).split(path.sep).join('/');
  const text = await readFile(file, 'utf8');
  for (const rule of RULES) {
    if (rule.regex.test(text)) findings.push(`${rel}: possible ${rule.name}`);
  }
}

if (findings.length > 0) {
  console.error('Secret scan failed:');
  for (const finding of findings) console.error(`  - ${finding}`);
  process.exit(1);
}
console.log(`Secret scan passed: ${files.length} text files scanned, no high-signal secrets found.`);
