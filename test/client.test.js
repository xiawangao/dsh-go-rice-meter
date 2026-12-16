// Browser-half tests: loader entry, slot registration, manifest, formatting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const clientSrc = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8');

function loadClient() {
  const entries = [];
  const sandbox = { window: { __ModuleLoader__: { load: (entry) => entries.push(entry) } } };
  vm.createContext(sandbox);
  vm.runInContext(clientSrc, sandbox, { filename: 'lib/client.js' });
  assert.equal(entries.length, 1, 'loader must be called exactly once');
  const fakeReact = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useEffect: () => {},
    useLayoutEffect: () => {},
    useRef: (value) => ({ current: value ?? null }),
    useState: (value) => [value, () => {}],
  };
  const mod = entries[0].factory((name) => {
    if (name === 'react') return fakeReact;
    throw new Error('unexpected require: ' + name);
  });
  return { entry: entries[0], mod };
}

test('loader entry id equals the package name', () => {
  const { entry, mod } = loadClient();
  assert.equal(entry.id, pkg.name);
  assert.equal(mod.name, 'dsh-go-rice-meter');
  assert.deepEqual([...mod.inject], ['slots']);
});

test('module registers one shell.overlay cell with a component', () => {
  const { mod } = loadClient();
  const injected = [];
  const registered = [];
  const ctx = {
    slots: {
      inject: (name, fn) => {
        injected.push(name);
        fn();
      },
      register: (meta, component) => {
        registered.push({ meta, component });
        return () => {};
      },
    },
  };
  mod.apply(ctx);
  assert.deepEqual(injected, ['shell.overlay']);
  assert.equal(registered.length, 1);
  assert.equal(registered[0].meta.id, 'dsh-go-rice-meter:hits');
  assert.equal(registered[0].meta.name, 'shell.overlay');
  assert.equal(typeof registered[0].component, 'function');
});

test('formatYuan matches the damage-number look', () => {
  const { mod } = loadClient();
  const { formatYuan } = mod.__test;
  assert.equal(formatYuan(0.0015), '-0.0015¥');
  assert.equal(formatYuan(0.02), '-0.02¥');
  assert.equal(formatYuan(1.5), '-1.50¥');
  assert.equal(formatYuan(0.000012), '-0.000012¥');
  assert.equal(formatYuan(0.0000001), '-0.000001¥');
  assert.equal(formatYuan(0), '-0¥');
  assert.equal(formatYuan('bad'), '-0¥');
});

test('formatBalance renders four decimals with the currency symbol', () => {
  const { mod } = loadClient();
  const { formatBalance } = mod.__test;
  assert.equal(formatBalance('CNY', 33.21467), '¥33.2147');
  assert.equal(formatBalance('USD', 1), '$1.0000');
  assert.equal(formatBalance('CNY', -5), '¥0.0000');
  assert.equal(formatBalance(undefined, 2), ' 2.0000');
});

test('moneyDigits keeps six rolling decimals under one yuan', () => {
  const { mod } = loadClient();
  const { moneyDigits } = mod.__test;
  assert.equal(moneyDigits(0), '0.000000');
  assert.equal(moneyDigits(0.0015), '0.001500');
  assert.equal(moneyDigits(0.123456), '0.123456');
  assert.equal(moneyDigits(1.5), '1.50');
  assert.equal(moneyDigits(-1), '0.000000');
  assert.equal(moneyDigits('x'), '0.000000');
});

test('classify gives crit, cache-hit and default styles', () => {
  const { mod } = loadClient();
  const { classify } = mod.__test;
  assert.equal(classify({ cost: 0.06, hit: 0, miss: 100 }), 'crit');
  assert.equal(classify({ cost: 0.02, hit: 0, miss: 100 }), 'crit');
  assert.equal(classify({ cost: 0.002, hit: 80, miss: 20 }), 'hit');
  assert.equal(classify({ cost: 0.002, hit: 0, miss: 100 }), '');
  assert.equal(classify({ cost: 0.002 }), '');
  assert.equal(classify(null), '');
});

test('dominantClass picks the spend bucket by host token weights', () => {
  const { mod } = loadClient();
  const { dominantClass } = mod.__test;
  // crit threshold wins over everything
  assert.equal(dominantClass({ cost: 0.02, hit: 100, miss: 1, out: 1 }), 'crit');
  // hit 80 × 0.02 = 1.6 vs miss 20 × 1 = 20 → miss dominates
  assert.equal(dominantClass({ cost: 0.002, hit: 80, miss: 20 }), 'miss');
  // cache hit dominates when its volume swamps miss
  assert.equal(dominantClass({ cost: 0.002, hit: 100000, miss: 10, out: 0 }), 'hit');
  // output weight 4 dominates
  assert.equal(dominantClass({ cost: 0.001, hit: 0, miss: 10, out: 10 }), 'out');
  // no token data → empty (rendered as default output colour)
  assert.equal(dominantClass({ cost: 0.001 }), '');
  assert.equal(dominantClass(null), '');
});

test('formatCountdown pads HH:MM:SS', () => {
  const { mod } = loadClient();
  const { formatCountdown } = mod.__test;
  assert.equal(formatCountdown(0), '00:00:00');
  assert.equal(formatCountdown(65_000), '00:01:05');
  assert.equal(formatCountdown(2 * 3600_000 + 13 * 60_000 + 45_000), '02:13:45');
  assert.equal(formatCountdown(-5000), '00:00:00');
  assert.equal(formatCountdown('bad'), '');
  assert.equal(formatCountdown(NaN), '');
});

test('no flying pop layer remains; rolling digits and both themes exist', () => {
  assert.ok(!/className:\s*"dwd-pop/.test(clientSrc));
  assert.ok(!clientSrc.includes('dwd-pops'));
  assert.ok(clientSrc.includes('dwd-digit-strip'));
  assert.ok(clientSrc.includes('theme-steel'));
  assert.ok(clientSrc.includes('theme-blue'));
  assert.ok(clientSrc.includes('dwd-pill'));
  assert.ok(clientSrc.includes('dwd-ledger'));
  assert.ok(clientSrc.includes('dwd-tabs'));
});

test('ledger helpers format amounts, Beijing clock and short model names', () => {
  const { mod } = loadClient();
  const { formatAmount, formatClock, shortModel } = mod.__test;
  assert.equal(formatAmount(0), '¥0');
  assert.equal(formatAmount(0.0015), '¥0.0015');
  assert.equal(formatAmount(0.02), '¥0.02');
  assert.equal(formatAmount(2), '¥2.00');
  assert.equal(formatAmount(0.000012), '¥0.000012');
  assert.equal(formatClock(Date.parse('2026-12-16T10:00:05+08:00')), '10:00:05');
  assert.equal(formatClock('bad'), '--:--:--');
  assert.equal(shortModel('deepseek-flash'), 'flash');
  assert.equal(shortModel('deepseek-pro'), 'pro');
  assert.equal(shortModel(''), 'ds');
});

test('buildBill summarizes today, budget, balance, countdown and recent flows', () => {
  const { mod } = loadClient();
  const { buildBill } = mod.__test;
  const text = buildBill({
    today: {
      day: '2026-12-16',
      spent: 1.5,
      calls: 2,
      hit: 1000,
      miss: 500,
      out: 200,
      saved: 0.05,
    },
    recent: [
      {
        ts: Date.parse('2026-12-16T10:00:05+08:00'),
        model: 'deepseek-pro',
        cost: 0.02,
        hit: 0,
        miss: 0,
        out: 0,
      },
    ],
    balance: { currency: 'CNY', value: 33.2 },
    marketPeak: true,
    countdown: '00:45:12',
    budget: 5,
    nowMs: Date.parse('2026-12-16T10:00:00+08:00'),
  });
  assert.match(text, /大白饭账单 · 2026-12-16/);
  assert.match(text, /今日花费：¥1\.50/);
  assert.match(text, /每日预算：¥5\.00（已用 30%）/);
  assert.match(text, /今日调用：2 笔/);
  assert.match(text, /缓存命中率：66\.7%/);
  assert.match(text, /缓存省下：¥0\.05/);
  assert.match(text, /当前余额：¥33\.2000/);
  assert.match(text, /当前时段：峰 · 距谷 00:45:12/);
  assert.match(text, /10:00:05 pro -¥0\.02 暴击/);
});

test('decideCursor seeds, consumes, paginates and survives engine restart', () => {
  const { mod } = loadClient();
  const { decideCursor } = mod.__test;

  // first answer only seeds the cursor
  let step = decideCursor(-1, { seq: 12, hits: [{ seq: 11 }, { seq: 12 }] });
  assert.equal(step.cursor, 12);
  assert.deepEqual([...step.hits], []);

  // normal: only newer hits, oldest first
  step = decideCursor(12, { seq: 15, hits: [{ seq: 13 }, { seq: 14 }, { seq: 15 }] });
  assert.equal(step.cursor, 15);
  assert.deepEqual([...step.hits.map((h) => h.seq)], [13, 14, 15]);

  // burst larger than one page (server caps at 32): cursor stops at the last
  // delivered hit so the next poll continues with the rest — no skipping.
  const burst = [];
  for (let i = 1; i <= 32; i++) burst.push({ seq: i });
  step = decideCursor(0, { seq: 40, hits: burst });
  assert.equal(step.cursor, 32);
  step = decideCursor(32, { seq: 40, hits: [{ seq: 33 }, { seq: 40 }] });
  assert.equal(step.cursor, 40);
  assert.deepEqual([...step.hits.map((h) => h.seq)], [33, 40]);

  // engine restart: seq went backwards → reset and wait for the next poll
  step = decideCursor(500, { seq: 2, hits: [{ seq: 1 }, { seq: 2 }] });
  assert.equal(step.cursor, 0);
  assert.deepEqual([...step.hits], []);
});

test('manifest and patch stay consistent', () => {
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml');
  assert.equal(pkg.dsh.client.platform, 'web');
  assert.equal(pkg.exports['./client'], './lib/client.js');
  assert.match(patch, new RegExp('id: ' + pkg.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(patch, new RegExp('name: ' + pkg.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.ok(pkg.files.includes('lib'));
});
