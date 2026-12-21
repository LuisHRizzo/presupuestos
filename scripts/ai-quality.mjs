import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';

const mode = process.argv[2] === 'all' ? 'all' : 'changed';

const IGNORED_PREFIXES = [
  'dist/',
  'node_modules/',
  'backend/node_modules/',
  '.agent-guidelines/',
  '.agents/',
  '.claude/',
  '.cursor/',
  '.github/',
  'datos/',
];
const IGNORED_EXACT = new Set([
  'AGENTS.md',
  'package-lock.json',
  'backend/package-lock.json',
  'tsconfig.tsbuildinfo',
]);

const LINT_EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']);
const FORMAT_EXTS = new Set([
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.mdx',
  '.css',
  '.scss',
  '.yml',
  '.yaml',
  '.html',
  '.svg',
]);

function extOf(file) {
  const idx = file.lastIndexOf('.');
  return idx === -1 ? '' : file.slice(idx).toLowerCase();
}

function isIgnored(file) {
  const norm = file.replace(/\\/g, '/');
  if (IGNORED_EXACT.has(norm)) return true;
  return IGNORED_PREFIXES.some((prefix) => norm.startsWith(prefix));
}

function runCommand(cmd, args) {
  const res = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function runBatched(cmd, baseArgs, files, batchSize = 40) {
  for (let i = 0; i < files.length; i += batchSize) {
    runCommand(cmd, [...baseArgs, ...files.slice(i, i + batchSize)]);
  }
}

function getChangedFiles() {
  const tracked = execSync('git diff --name-only --diff-filter=ACMRT HEAD', { encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);
  const untracked = execSync('git ls-files --others --exclude-standard', { encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);

  const unique = Array.from(new Set([...tracked, ...untracked])).filter(
    (f) => !isIgnored(f) && fs.existsSync(f),
  );
  return unique;
}

if (mode === 'all') {
  console.log('==> [ai:quality] typecheck');
  runCommand('npm', ['run', 'typecheck']);

  console.log('==> [ai:quality] lint --fix');
  runCommand('npx', ['eslint', '--fix', '.']);

  console.log('==> [ai:quality] format');
  runCommand('npx', ['prettier', '--write', '.']);

  console.log('==> [ai:quality] OK');
  process.exit(0);
}

const changed = getChangedFiles();
if (changed.length === 0) {
  console.log('==> [ai:quality:changed] Sin archivos modificados.');
  process.exit(0);
}

const tsFiles = changed.filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'));
const lintFiles = changed.filter((f) => LINT_EXTS.has(extOf(f)));
const formatFiles = changed.filter((f) => FORMAT_EXTS.has(extOf(f)));

if (tsFiles.length > 0) {
  console.log(`==> [ai:quality:changed] typecheck (${tsFiles.length} archivos TS/TSX)`);
  runCommand('npm', ['run', 'typecheck']);
}

if (lintFiles.length > 0) {
  console.log(`==> [ai:quality:changed] lint --fix (${lintFiles.length} archivos)`);
  runBatched('npx', ['eslint', '--fix'], lintFiles);
}

if (formatFiles.length > 0) {
  console.log(`==> [ai:quality:changed] format (${formatFiles.length} archivos)`);
  runBatched('npx', ['prettier', '--write'], formatFiles);
}

console.log('==> [ai:quality:changed] OK');
