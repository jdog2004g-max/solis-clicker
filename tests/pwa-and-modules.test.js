import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP_VERSION } from '../src/core/pwa.js';

const ROOT = process.cwd();

function listSrcJs(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listSrcJs(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

test('sw.js PRECACHE_ASSETS uses relative ./ paths, exists on disk, and covers all src modules', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const m = sw.match(/const PRECACHE_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(m, 'PRECACHE_ASSETS array missing in sw.js');
  const assets = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.ok(assets.length > 25, 'PRECACHE_ASSETS unexpectedly small');

  for (const asset of assets) {
    assert.ok(asset.startsWith('./'), `Asset path must be relative ./ : ${asset}`);
    const target = asset === './' ? 'index.html' : asset.slice(2);
    assert.ok(fs.existsSync(path.join(ROOT, target)), `Precached file missing on disk: ${target}`);
  }

  const assetSet = new Set(assets);
  for (const full of listSrcJs(path.join(ROOT, 'src'))) {
    const rel = './' + path.relative(ROOT, full).replace(/\\/g, '/');
    assert.ok(assetSet.has(rel), `src module missing from sw.js PRECACHE_ASSETS: ${rel}`);
  }
});

test('manifest.json is valid JSON with 10-era branding and existing icons', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.doesNotMatch(manifest.name, /4-Era/i);
  assert.doesNotMatch(manifest.description, /4-Era/i);
  assert.match(manifest.name, /10-Era/i);
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(ROOT, icon.src)), `Icon missing on disk: ${icon.src}`);
  }
});

test('index.html loads src/main.js as ES module with PWA banner and zero legacy ?v=42 tags', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /<script type="module" src="src\/main\.js"><\/script>/);
  assert.match(html, /id="pwaUpdateBanner"/);
  assert.match(html, /id="btnPwaUpdateNow"/);
  assert.match(html, /id="btnPwaUpdateDismiss"/);
  assert.doesNotMatch(html, /\?v=42/);
  assert.doesNotMatch(html, /\?v=7/);
  assert.doesNotMatch(html, /<script src="game\.js"/);
  assert.doesNotMatch(html, /<script src="math\.js"/);
  assert.doesNotMatch(html, /<script src="eras\.js"/);
  assert.doesNotMatch(html, /<script src="blackjack\.js"/);
});

test('APP_VERSION matches sw.js CACHE_NAME and index.html #appVersionBadge', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, new RegExp(`const CACHE_NAME = 'solis-clicker-${APP_VERSION}';`));
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /id="appVersionBadge"/);
  assert.ok(html.includes(`Version ${APP_VERSION}`), `index.html missing Version ${APP_VERSION}`);
});
