import test from 'node:test';
import assert from 'node:assert/strict';
import { ERA_ORDER, csprngInt } from '../src/math/index.js';
import {
  getEraConfig,
  getEraPrestigeThreshold,
  getEraPrestigeMilestone,
  getEraHelpers,
  buildEraStrips,
  drawEraOrbPrize,
  drawEraHoldSpecial,
  resolveEraHoldSpecial,
  runEraSample,
  resolveGreeceCascades,
  evaluateRomeGrid,
  createEmptyRuneSpots,
  resolveNorseClusters,
  evaluateCamelotGrid,
  resolveIndustrialTumbles,
  evaluateWwiiGrid,
  evaluateApolloGrid,
  applyModernAutoNudge,
  evaluateModernGrid,
} from '../src/eras/index.js';

function makeEraState(id, ascensions = 0, volatility = 'medium') {
  const cfg = getEraConfig(id);
  const upg = {};
  cfg.upgrades.forEach((u) => { upg[u.id] = 0; });
  return {
    ascensions,
    volatility,
    upg,
    astral: {},
    solarRelics: {},
    craft: { wilds: [], orbs: [], relics: [] },
  };
}

function sampleStops(strips) {
  return strips.map((s) => csprngInt(s.length));
}

function buildGrid(strips, stops, rows) {
  return strips.map((strip, c) => Array.from({ length: rows }, (_, r) => strip[(stops[c] + r) % strip.length]));
}

test('All 9 eras expose valid configs, strips, orb prizes, and hold specials', () => {
  for (const id of ERA_ORDER) {
    const cfg = getEraConfig(id);
    assert.ok(cfg.cols >= 3 && cfg.rows >= 3, `${id} invalid dimensions`);
    assert.ok(cfg.upgrades.length > 5, `${id} missing upgrades`);
    assert.ok(cfg.ladder.length >= 4, `${id} missing prestige ladder`);

    const st = makeEraState(id, 4, 'medium');
    const h = getEraHelpers(id, st);
    const orb = drawEraOrbPrize(id, true);
    assert.ok(orb && typeof orb.label === 'string' && Number.isFinite(orb.mult));

    const special = drawEraHoldSpecial(id, true);
    assert.ok(special && special.id, `${id} failed drawEraHoldSpecial`);
    const locked = { '0,0': { val: 100, label: '10×', mult: 10 }, '1,0': { val: 200, label: '20×', mult: 20 } };
    const resolved = resolveEraHoldSpecial(id, special, 0, 1, cfg.cols, cfg.rows, locked, 10, h, { lives: 3 }, cfg.jackpots, {});
    assert.ok(resolved && typeof resolved.hudMsg === 'string');

    if (id !== 'egypt') {
      const built = buildEraStrips(id, st);
      assert.equal(built.base.length, cfg.cols, `${id} base strip count mismatch`);
      assert.equal(built.fs.length, cfg.cols, `${id} fs strip count mismatch`);
      assert.ok(h.masteryPayMult === 1.0);
    }
  }
});

test('Post-P4 Mastery thresholds, milestones, and Extreme scaling work across all 8 non-Egypt eras', () => {
  const expectedBaseP4 = {
    greece: 300000000000000,
    rome: 750000000000000,
    norse: 2000000000000000,
    camelot: 300000000000000,
    industrial: 15000000000000000,
    wwii: 55000000000000000,
    apollo: 1200000000000000000,
    modern: 4800000000000000000,
  };
  const expectedRatio = {
    greece: 5.5, rome: 5.5, norse: 5.5,
    camelot: 6.0, industrial: 6.0,
    wwii: 6.5, apollo: 6.5, modern: 6.5,
  };

  for (const id of ERA_ORDER.filter((x) => x !== 'egypt')) {
    assert.equal(getEraPrestigeThreshold(id, 4), expectedBaseP4[id], `${id} P4 baseline changed`);
    for (let asc = 5; asc <= 8; asc++) {
      const r = getEraPrestigeThreshold(id, asc) / getEraPrestigeThreshold(id, asc - 1);
      assert.ok(Math.abs(r - expectedRatio[id]) < 0.01, `${id} asc=${asc} expected ${expectedRatio[id]}× got ${r}`);
    }

    const ms = getEraPrestigeMilestone(id, 5, { vaults: 1, freeSpins: 2 });
    assert.equal(ms.req, 3, `${id} M1 req should be 3`);
    assert.equal(ms.cur, 3, `${id} M1 cur should sum vaults + freeSpins`);
    assert.equal(getEraPrestigeMilestone(id, 15, {}).req, 5, `${id} Mastery req should cap at 5`);

    const hP4 = getEraHelpers(id, makeEraState(id, 4, 'extreme'));
    const hM3 = getEraHelpers(id, makeEraState(id, 7, 'extreme'));
    assert.ok(Math.abs(hM3.masteryPayMult - (1.38 ** 3)) < 1e-6);
    assert.ok(hM3.bonusPayMult > hP4.bonusPayMult * 2.5, `${id} Extreme Mastery bonusPayMult did not scale`);

    // Verify runEraSample produces finite positive RTP across P0/P4/M3
    for (const asc of [0, 4, 7]) {
      for (const vol of ['medium', 'high', 'extreme']) {
        if (asc === 0 && vol === 'extreme') continue;
        const st = makeEraState(id, asc, vol);
        const built = buildEraStrips(id, st);
        const sample = runEraSample(id, st, built.base, built.fs, null, 80);
        assert.ok(Number.isFinite(sample.rawRtp) && sample.rawRtp >= 0, `${id} asc=${asc} ${vol} invalid RTP`);
      }
    }
  }
});

test('All 8 non-Egypt evaluators execute cleanly on generated grids', () => {
  for (const id of ERA_ORDER.filter((x) => x !== 'egypt')) {
    const cfg = getEraConfig(id);
    const st = makeEraState(id, 4, 'medium');
    const h = getEraHelpers(id, st);
    const { base } = buildEraStrips(id, st);
    const stops = sampleStops(base);
    const grid = buildGrid(base, stops, cfg.rows);

    if (id === 'greece') {
      const res = resolveGreeceCascades(base, stops, h, 1, 10, false);
      assert.ok(Array.isArray(res.steps) && Number.isFinite(res.totalWin));
    } else if (id === 'rome') {
      const res = evaluateRomeGrid(grid, h, 1, 10);
      assert.ok(Number.isFinite(res.totalWin));
    } else if (id === 'norse') {
      const res = resolveNorseClusters(base, stops, h, createEmptyRuneSpots(), 10, false, 1);
      assert.ok(Array.isArray(res.steps) && Number.isFinite(res.totalWin));
    } else if (id === 'camelot') {
      const res = evaluateCamelotGrid(grid, h, 1, 10);
      assert.ok(Number.isFinite(res.totalWin));
    } else if (id === 'industrial') {
      const res = resolveIndustrialTumbles(base, stops, h, 1, 10, false, 1);
      assert.ok(Array.isArray(res.steps) && Number.isFinite(res.totalWin));
    } else if (id === 'wwii') {
      const res = evaluateWwiiGrid(grid, h, 1, 10);
      assert.ok(Number.isFinite(res.totalWin));
    } else if (id === 'apollo') {
      const res = evaluateApolloGrid(grid, h, 1, 10);
      assert.ok(Number.isFinite(res.totalWin));
    } else if (id === 'modern') {
      const nudged = applyModernAutoNudge(base, stops, h);
      assert.ok(nudged && Array.isArray(nudged.stops));
      const res = evaluateModernGrid(grid, h, 1, 10);
      assert.ok(Number.isFinite(res.totalWin));
    }
  }
});
