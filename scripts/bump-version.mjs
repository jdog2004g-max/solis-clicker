import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

const STATIC_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icon-180.png',
  './icon-512.png',
];

function listSrcJs(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listSrcJs(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

function buildPrecacheBlock() {
  const srcAssets = listSrcJs(path.join(ROOT, 'src'))
    .map((full) => './' + path.relative(ROOT, full).replace(/\\/g, '/'))
    .sort();
  const all = [...STATIC_ASSETS, ...srcAssets];
  const lines = all.map((a) => `  '${a}',`).join('\n');
  return `const PRECACHE_ASSETS = [\n${lines}\n];`;
}

function replaceOrThrow(content, regex, replacement, label, file) {
  if (!regex.test(content)) {
    throw new Error(`Could not find ${label} in ${file}`);
  }
  return content.replace(regex, replacement);
}

const arg = process.argv[2];
if (!arg) {
  console.error('Usage: node scripts/bump-version.mjs <version|--sync-precache>');
  process.exit(1);
}

const syncOnly = arg === '--sync-precache';
const swPath = path.join(ROOT, 'sw.js');
let sw = fs.readFileSync(swPath, 'utf8');
sw = replaceOrThrow(
  sw,
  /const PRECACHE_ASSETS = \[[\s\S]*?\];/,
  buildPrecacheBlock(),
  'PRECACHE_ASSETS block',
  'sw.js'
);

if (syncOnly) {
  fs.writeFileSync(swPath, sw, 'utf8');
  console.log('Synced sw.js PRECACHE_ASSETS.');
  process.exit(0);
}

const match = arg.match(/^v?(\d+)$/i);
if (!match) {
  console.error(`Invalid version "${arg}". Expected an integer like 47 or v47.`);
  process.exit(1);
}

const num = match[1];
const tag = `v${num}`;
const semver = `${num}.0.0`;

// 1. Update sw.js
sw = replaceOrThrow(
  sw,
  /Solis Clicker v\d+/,
  `Solis Clicker ${tag}`,
  'header comment version',
  'sw.js'
);
sw = replaceOrThrow(
  sw,
  /const CACHE_NAME = 'solis-clicker-v\d+';/,
  `const CACHE_NAME = 'solis-clicker-${tag}';`,
  'CACHE_NAME',
  'sw.js'
);
fs.writeFileSync(swPath, sw, 'utf8');

// 2. Update src/core/pwa.js
const pwaPath = path.join(ROOT, 'src/core/pwa.js');
let pwa = fs.readFileSync(pwaPath, 'utf8');
pwa = replaceOrThrow(
  pwa,
  /export const APP_VERSION = 'v\d+';/,
  `export const APP_VERSION = '${tag}';`,
  'APP_VERSION',
  'src/core/pwa.js'
);
fs.writeFileSync(pwaPath, pwa, 'utf8');

// 3. Update package.json
const pkgPath = path.join(ROOT, 'package.json');
let pkg = fs.readFileSync(pkgPath, 'utf8');
pkg = replaceOrThrow(
  pkg,
  /"version": "\d+\.\d+\.\d+"/,
  `"version": "${semver}"`,
  'version field',
  'package.json'
);
fs.writeFileSync(pkgPath, pkg, 'utf8');

// 4. Update index.html
const htmlPath = path.join(ROOT, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
html = replaceOrThrow(
  html,
  /(id="appVersionBadge"[^>]*>)\s*Version v\d+\s*(<)/,
  `$1Version ${tag}$2`,
  '#appVersionBadge version text',
  'index.html'
);
fs.writeFileSync(htmlPath, html, 'utf8');

console.log(`Bumped version to ${tag} (${semver}) and synced sw.js PRECACHE_ASSETS.`);
