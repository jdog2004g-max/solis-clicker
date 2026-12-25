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

test('All ES modules import every referenced cross-module export (bonus & big-win regression)', () => {
  const overlays = fs.readFileSync(path.join(ROOT, 'src/engine/overlays.js'), 'utf8');
  assert.match(overlays, /import\s*\{[^}]*\bgetActiveSpinSpeed\b[^}]*\}\s*from\s*'\.\.\/core\/economy\.js'/);
  assert.match(overlays, /import\s*\{[^}]*\badvanceBounty\b[^}]*\}\s*from\s*'\.\/fx-bounties\.js'/);
  assert.match(overlays, /import\s*\{[^}]*\bFEATURE_INFO\b[^}]*\}\s*from\s*'\.\.\/math\/index\.js'/);

  const modern = fs.readFileSync(path.join(ROOT, 'src/bonuses/modern.js'), 'utf8');
  assert.match(modern, /import\s*\{[^}]*\bgetEffectivePopPermille\b[^}]*\}\s*from\s*'\.\.\/core\/economy\.js'/);
  assert.match(modern, /\bgetEffectivePopPermille\(h\)/);
  assert.doesNotMatch(modern, /\bh\.basePopPermille\b/);

  const coreModules = [
    'src/core/economy.js',
    'src/engine/fx-bounties.js',
    'src/math/index.js',
    'src/core/state.js',
    'src/core/dom.js',
  ];
  const coreExports = new Map();
  for (const rel of coreModules) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) {
      coreExports.set(m[1], rel);
    }
    for (const m of code.matchAll(/export\s*\{([\s\S]*?)\}/g)) {
      for (const part of m[1].split(',')) {
        const t = part.trim();
        if (!t) continue;
        const asM = t.match(/as\s+([A-Za-z0-9_$]+)/);
        const name = asM ? asM[1] : t.split(/\s+/)[0];
        if (!coreExports.has(name)) coreExports.set(name, rel);
      }
    }
  }

  function tokenize(code) {
    const tokens = [];
    let i = 0;
    const n = code.length;
    while (i < n) {
      const ch = code[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '/' && code[i + 1] === '/') { while (i < n && code[i] !== '\n') i++; continue; }
      if (ch === '/' && code[i + 1] === '*') { i += 2; while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++; i += 2; continue; }
      if (ch === '"' || ch === "'") {
        const q = ch; i++;
        while (i < n && code[i] !== q) { if (code[i] === '\\') i++; i++; }
        i++;
        tokens.push({ type: 'str', val: '' });
        continue;
      }
      if (ch === '`') {
        i++;
        while (i < n) {
          if (code[i] === '\\') { i += 2; continue; }
          if (code[i] === '`') { i++; break; }
          if (code[i] === '$' && code[i + 1] === '{') {
            i += 2;
            let expr = '';
            let depth = 1;
            while (i < n && depth > 0) {
              if (code[i] === '\\') { expr += code[i] + (code[i + 1] || ''); i += 2; continue; }
              if (code[i] === '{') depth++;
              else if (code[i] === '}') { depth--; if (depth === 0) { i++; break; } }
              expr += code[i++];
            }
            tokens.push({ type: 'punct', val: '(' }, ...tokenize(expr), { type: 'punct', val: ')' });
            continue;
          }
          i++;
        }
        tokens.push({ type: 'str', val: '' });
        continue;
      }
      if (ch === '/') {
        const prev = tokens[tokens.length - 1];
        const canBeRegex = !prev || (prev.type === 'punct' && !')]}\''.includes(prev.val)) || (prev.type === 'id' && ['return', 'case', 'throw', 'typeof', 'void', 'in', 'of', 'new'].includes(prev.val));
        if (canBeRegex) {
          i++;
          let inClass = false;
          while (i < n) {
            if (code[i] === '\\') { i += 2; continue; }
            if (code[i] === '[') inClass = true;
            else if (code[i] === ']') inClass = false;
            else if (code[i] === '/' && !inClass) { i++; break; }
            i++;
          }
          while (i < n && /[a-z]/i.test(code[i])) i++;
          tokens.push({ type: 'regex', val: '' });
          continue;
        }
      }
      if (/[A-Za-z_$]/.test(ch)) {
        let s = '';
        while (i < n && /[A-Za-z0-9_$]/.test(code[i])) s += code[i++];
        tokens.push({ type: 'id', val: s });
        continue;
      }
      if (/[0-9]/.test(ch)) {
        while (i < n && /[0-9a-fA-FxXoObBn._]/.test(code[i])) i++;
        tokens.push({ type: 'num', val: '' });
        continue;
      }
      tokens.push({ type: 'punct', val: ch });
      i++;
    }
    return tokens;
  }

  const missing = [];
  for (const full of listSrcJs(path.join(ROOT, 'src'))) {
    const rel = path.relative(ROOT, full).replace(/\\/g, '/');
    const code = fs.readFileSync(full, 'utf8');
    const declared = new Set();

    for (const m of code.matchAll(/import\s*\{([\s\S]*?)\}\s*from/g)) {
      for (const part of m[1].split(',')) {
        const t = part.trim();
        if (!t) continue;
        const asM = t.match(/as\s+([A-Za-z0-9_$]+)/);
        declared.add(asM ? asM[1] : t.split(/\s+/)[0]);
      }
    }
    for (const m of code.matchAll(/import\s+([A-Za-z0-9_$]+)\s+from/g)) declared.add(m[1]);
    for (const m of code.matchAll(/\b(?:function|class)\s+([A-Za-z0-9_$]+)/g)) declared.add(m[1]);
    for (const m of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z0-9_$]+)/g)) declared.add(m[1]);
    for (const m of code.matchAll(/\b(?:const|let|var)\s*\{([^}]+)\}/g)) {
      for (const p of m[1].split(',')) {
        const t = p.trim();
        if (!t) continue;
        const noDef = t.split('=')[0].trim();
        const rhs = noDef.includes(':') ? noDef.split(':')[1].trim() : noDef;
        if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(rhs)) declared.add(rhs);
      }
    }
    for (const m of code.matchAll(/\b(?:const|let|var)\s*\[([^\]]+)\]/g)) {
      for (const p of m[1].split(',')) {
        const id = p.replace(/^\.\.\./, '').split('=')[0].trim();
        if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(id)) declared.add(id);
      }
    }
    for (const m of code.matchAll(/(?:function\s*[A-Za-z0-9_$]*|constructor)\s*\(([^()]*)\)\s*\{/g)) {
      for (const tok of m[1].matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\b/g)) declared.add(tok[1]);
    }
    for (const m of code.matchAll(/\(([^()]*)\)\s*=>/g)) {
      for (const tok of m[1].matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\b/g)) declared.add(tok[1]);
    }
    for (const m of code.matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\s*=>/g)) declared.add(m[1]);
    for (const m of code.matchAll(/catch\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)/g)) declared.add(m[1]);

    const body = code
      .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?/gm, (s) => s.replace(/[^\n]/g, ' '))
      .replace(/^export\s*\{[\s\S]*?\};?/gm, (s) => s.replace(/[^\n]/g, ' '));
    const toks = tokenize(body);
    const seen = new Set();
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.type !== 'id') continue;
      const prev = toks[i - 1];
      const next = toks[i + 1];
      if (prev && prev.type === 'punct' && prev.val === '.') continue;
      if (next && next.type === 'punct' && next.val === ':') continue;
      if (prev && prev.type === 'id' && ['import', 'export', 'from', 'as', 'function', 'class', 'const', 'let', 'var'].includes(prev.val)) continue;
      if (declared.has(t.val) || seen.has(t.val)) continue;
      if (coreExports.has(t.val)) {
        seen.add(t.val);
        missing.push(`${rel}: ${t.val} (from ${coreExports.get(t.val)})`);
      }
    }
  }
  assert.deepEqual(missing, [], `Missing cross-module imports detected:\n${missing.join('\n')}`);
});

test('No ES module mutates an imported live binding directly', () => {
  const violations = [];
  for (const full of listSrcJs(path.join(ROOT, 'src'))) {
    const rel = path.relative(ROOT, full).replace(/\\/g, '/');
    const code = fs.readFileSync(full, 'utf8');
    const imports = new Set();
    for (const m of code.matchAll(/import\s*\{([\s\S]*?)\}\s*from\s*["'][^"']+["'];?/g)) {
      for (const part of m[1].split(',')) {
        const t = part.trim();
        if (!t) continue;
        const asM = t.match(/as\s+([A-Za-z0-9_$]+)/);
        imports.add(asM ? asM[1] : t.split(/\s+/)[0]);
      }
    }
    const stripped = code
      .replace(/\/\*[\s\S]*?\*\//g, (s) => s.replace(/[^\n]/g, ' '))
      .replace(/\/\/[^\n]*/g, '');
    const lines = stripped.split('\n');
    lines.forEach((line, idx) => {
      if (/^\s*import\s/.test(line)) return;
      for (const imp of imports) {
        const postOrAssign = new RegExp(`(?<![.\\w$])${imp}\\s*(?:\\+\\+|--|\\+=|-=|\\*=|\\/=|=(?![=>]))`);
        const preInc = new RegExp(`(?:\\+\\+|--)\\s*${imp}(?![.\\w$])`);
        if (postOrAssign.test(line) || preInc.test(line)) {
          violations.push(`${rel}:${idx + 1}: mutates imported "${imp}" -> ${line.trim()}`);
        }
      }
    });
  }
  assert.deepEqual(violations, [], `Illegal mutations of imported bindings:\n${violations.join('\n')}`);
});

test('src/ module import graph has zero circular dependencies', () => {
  const files = listSrcJs(path.join(ROOT, 'src')).map((f) => path.relative(ROOT, f).replace(/\\/g, '/')).sort();
  const adj = new Map();
  for (const rel of files) {
    const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const deps = [];
    for (const m of txt.matchAll(/import\s+(?:[\s\S]*?from\s+)?["'](\.[^"']+)["']/g)) {
      deps.push(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
    }
    adj.set(rel, [...new Set(deps)]);
  }

  let idx = 0;
  const index = new Map();
  const low = new Map();
  const stack = [];
  const onStack = new Set();
  const cycles = [];

  function strongconnect(v) {
    index.set(v, idx);
    low.set(v, idx);
    idx++;
    stack.push(v);
    onStack.add(v);
    for (const w of (adj.get(v) || [])) {
      if (!index.has(w)) {
        strongconnect(w);
        low.set(v, Math.min(low.get(v), low.get(w)));
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v), index.get(w)));
      }
    }
    if (low.get(v) === index.get(v)) {
      const comp = [];
      while (true) {
        const w = stack.pop();
        onStack.delete(w);
        comp.push(w);
        if (w === v) break;
      }
      if (comp.length > 1) cycles.push(comp.sort());
    }
  }

  for (const rel of files) {
    if (!index.has(rel)) strongconnect(rel);
  }
  assert.deepEqual(cycles, [], `Circular import cycles detected:\n${cycles.map((c) => c.join(' <-> ')).join('\n')}`);
});

test('Only intentional read-only live state bindings are exported as let', () => {
  const allowed = new Set([
    'src/core/state.js::rootState',
    'src/core/state.js::state',
    'src/core/economy.js::LIVE_BASE_STRIPS',
    'src/core/economy.js::LIVE_FS_STRIPS',
    'src/core/economy.js::LIVE_MATH',
  ]);
  const found = [];
  for (const full of listSrcJs(path.join(ROOT, 'src'))) {
    const rel = path.relative(ROOT, full).replace(/\\/g, '/');
    const txt = fs.readFileSync(full, 'utf8');
    const lets = new Set();
    for (const m of txt.matchAll(/^(?:export\s+)?let\s+([A-Za-z0-9_$]+)/gm)) lets.add(m[1]);
    const exported = new Set();
    for (const m of txt.matchAll(/^export\s+let\s+([A-Za-z0-9_$]+)/gm)) exported.add(m[1]);
    for (const m of txt.matchAll(/export\s*\{([\s\S]*?)\}/g)) {
      for (const part of m[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/)[0].trim();
        if (lets.has(name)) exported.add(name);
      }
    }
    for (const name of exported) found.push(`${rel}::${name}`);
  }
  assert.deepEqual(new Set(found), allowed, `Unexpected exported let bindings: ${found.join(', ')}`);
});

test('uiHooks registry matches all call sites and is fully wired in src/main.js', () => {
  const hooksCode = fs.readFileSync(path.join(ROOT, 'src/core/hooks.js'), 'utf8');
  const blockM = hooksCode.match(/const uiHooks = \{([\s\S]*?)\n\};/);
  assert.ok(blockM, 'uiHooks object not found in src/core/hooks.js');
  const declared = new Set([...blockM[1].matchAll(/^\s*([A-Za-z0-9_$]+)\s*:/gm)].map((m) => m[1]));
  assert.ok(declared.size >= 20, 'uiHooks unexpectedly small');

  const unknown = [];
  for (const full of listSrcJs(path.join(ROOT, 'src'))) {
    const rel = path.relative(ROOT, full).replace(/\\/g, '/');
    if (rel === 'src/core/hooks.js') continue;
    const txt = fs.readFileSync(full, 'utf8');
    for (const m of txt.matchAll(/\buiHooks\.([A-Za-z0-9_$]+)/g)) {
      if (!declared.has(m[1])) unknown.push(`${rel}: uiHooks.${m[1]}`);
    }
  }
  assert.deepEqual(unknown, [], `Unknown uiHooks references:\n${unknown.join('\n')}`);

  const mainCode = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  const regM = mainCode.match(/registerUiHooks\(\{([\s\S]*?)\}\);/);
  assert.ok(regM, 'registerUiHooks({...}) missing in src/main.js');
  const registered = new Set([...regM[1].matchAll(/\b([A-Za-z0-9_$]+)\b/g)].map((m) => m[1]));
  const unwired = [...declared].filter((k) => !registered.has(k));
  assert.deepEqual(unwired, [], `Unregistered uiHooks in src/main.js: ${unwired.join(', ')}`);
});

test('sw.js uses cache reload on install and network-first for code/style/manifest assets', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /cache:\s*'reload'/);
  assert.match(sw, /\\.\(\?:js\|mjs\|css\|json\)\$/i);
});
