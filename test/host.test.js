// Host-half tests: per-call pricing, dedupe, ring buffer, stream live tap,
// feed route guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  apply,
  costOf,
  createBalanceCache,
  createHitStore,
  createStreamTracker,
  marketInfo,
  ROUTE,
} from '../lib/index.js';
import { nextPeakChangeAt } from '../lib/peak.js';

const PEAK = Date.parse('2026-12-16T10:00:00+08:00'); // Wednesday 10:00 → peak
const OFF = Date.parse('2026-12-16T20:00:00+08:00');
const WEEKEND = Date.parse('2026-12-19T10:00:00+08:00'); // Saturday → valley

const ev = (seq, over = {}) => ({
  type: 'assistant/message',
  seq,
  time: PEAK,
  data: {
    usage: { inputTokens: 1_000_000, cacheReadTokens: 0, outputTokens: 0 },
    message: { source: { model: 'deepseek-flash' } },
  },
  ...over,
});

test('flash miss price follows peak / off-peak / weekend valley', () => {
  const usage = { inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0 };
  assert.equal(costOf(usage, 'deepseek-flash', PEAK), 2);
  assert.equal(costOf(usage, 'deepseek-flash', OFF), 1);
  assert.equal(costOf(usage, 'deepseek-flash', WEEKEND), 1);
});

test('cache hits and output are priced separately', () => {
  const usage = { inputTokens: 0, cacheReadTokens: 1_000_000, outputTokens: 1_000_000 };
  assert.equal(costOf(usage, 'deepseek-flash', OFF), 4.02);
  assert.equal(costOf(usage, 'deepseek-flash', PEAK), 8.04);
});

test('cache writes are billed at the miss rate', () => {
  const usage = { inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 1_000_000, outputTokens: 0 };
  assert.equal(costOf(usage, 'deepseek-flash', OFF), 1);
  assert.equal(costOf(usage, 'deepseek-flash', PEAK), 2);
});

test('pro models use the pro table; empty usage costs zero', () => {
  const usage = { inputTokens: 1_000_000, cacheReadTokens: 0, outputTokens: 0 };
  assert.equal(costOf(usage, 'deepseek-pro', OFF), 4.5);
  assert.equal(costOf({}, 'deepseek-flash', PEAK), 0);
  assert.equal(costOf(null, 'deepseek-flash', PEAK), 0);
});

test('marketInfo exposes the current peak flag and output prices', () => {
  const peak = marketInfo(PEAK);
  assert.equal(peak.peak, true);
  assert.equal(peak.flashOut, 8);
  assert.equal(peak.proOut, 27);
  assert.equal(peak.nextChangeAt, Date.parse('2026-12-16T12:00:00+08:00'));
  const off = marketInfo(OFF);
  assert.equal(off.peak, false);
  assert.equal(off.flashOut, 4);
  assert.equal(off.nextChangeAt, Date.parse('2026-12-17T09:00:00+08:00'));
});

test('nextPeakChangeAt finds the next peak/valley flip', () => {
  const sec = (iso) => Math.floor(Date.parse(iso) / 1000);
  // Wednesday 10:00 peak → 12:00 valley
  assert.equal(nextPeakChangeAt(sec('2026-12-16T10:00:00+08:00')), sec('2026-12-16T12:00:00+08:00'));
  // one second before the morning peak → 09:00
  assert.equal(nextPeakChangeAt(sec('2026-12-16T08:59:59+08:00')), sec('2026-12-16T09:00:00+08:00'));
  // Wednesday evening valley → Thursday 09:00 peak
  assert.equal(nextPeakChangeAt(sec('2026-12-16T20:00:00+08:00')), sec('2026-12-17T09:00:00+08:00'));
  // Saturday all-day valley → Monday 09:00 peak
  assert.equal(nextPeakChangeAt(sec('2026-12-19T10:00:00+08:00')), sec('2026-12-21T09:00:00+08:00'));
  // 17:59:59 peak → 18:00 valley
  assert.equal(nextPeakChangeAt(sec('2026-12-16T17:59:59+08:00')), sec('2026-12-16T18:00:00+08:00'));
  // invalid input → null, and marketInfo exposes null too
  assert.equal(nextPeakChangeAt('bad'), null);
  assert.equal(marketInfo(NaN).nextChangeAt, null);
});

test('store records one hit per assistant/message and dedupes by session+seq', () => {
  const store = createHitStore();
  const first = store.record('s1', ev(1));
  assert.ok(first);
  assert.equal(first.cost, 2);
  assert.equal(first.model, 'deepseek-flash');
  assert.equal(first.peak, true);
  assert.equal(store.record('s1', ev(1)), null); // duplicate event
  assert.equal(store.record('s2', ev(1)).seq, 2); // other session: new hit
  assert.equal(store.record('s1', ev(2, { type: 'user/message' })), null);
  assert.equal(store.record('s1', ev(3, { data: {} })), null);
  assert.equal(store.record('s1', ev(4, { time: OFF })).peak, false);
  assert.equal(store.latest(), 3);
  assert.equal(store.totalSpent(), 5); // 2 + 2 + 1
});

test('after(cursor) returns only newer hits, oldest first', () => {
  const store = createHitStore();
  store.record('s', ev(1));
  store.record('s', ev(2));
  store.record('s', ev(3));
  assert.deepEqual(store.after(0).map((x) => x.seq), [1, 2, 3]);
  assert.deepEqual(store.after(2).map((x) => x.seq), [3]);
  assert.deepEqual(store.after(3), []);
  assert.deepEqual(store.after(0, 2).map((x) => x.seq), [1, 2]);
});

test('ring buffer keeps the newest hits', () => {
  const store = createHitStore({ limit: 2 });
  store.record('s', ev(1));
  store.record('s', ev(2));
  store.record('s', ev(3));
  assert.deepEqual(store.after(0).map((x) => x.seq), [2, 3]);
  assert.equal(store.latest(), 3);
});

test('today aggregates per Beijing day with cache savings; recent is cursor-free', () => {
  const store = createHitStore();
  const message = (seq, time, usage, model = 'deepseek-flash') => ({
    type: 'assistant/message',
    seq,
    time,
    data: { usage, message: { source: { model } } },
  });
  // Peak cache hit: 1M hit tokens cost 0.04, would cost 2 as miss → saved 1.96.
  store.record('s', message(1, PEAK, { inputTokens: 0, cacheReadTokens: 1_000_000, outputTokens: 0 }));
  // Peak miss + output: 2 + 8 = 10.
  store.record(
    's',
    message(2, PEAK, { inputTokens: 1_000_000, cacheReadTokens: 0, outputTokens: 1_000_000 }),
  );
  const today = store.today(PEAK);
  assert.equal(today.day, '2026-12-16');
  assert.equal(today.spent, 10.04);
  assert.equal(today.calls, 2);
  assert.equal(today.hit, 1_000_000);
  assert.equal(today.miss, 1_000_000);
  assert.equal(today.out, 1_000_000);
  assert.equal(today.saved, 1.96);

  // Next Beijing day starts empty, then accumulates its own numbers.
  const NEXT = Date.parse('2026-12-17T10:00:00+08:00');
  assert.deepEqual(store.today(NEXT), {
    day: '2026-12-17',
    spent: 0,
    calls: 0,
    hit: 0,
    miss: 0,
    out: 0,
    saved: 0,
  });
  // Pro peak cache hit: 0.3 cost, saved 9 - 0.3 = 8.7.
  store.record(
    's',
    message(3, NEXT, { inputTokens: 0, cacheReadTokens: 1_000_000, outputTokens: 0 }, 'deepseek-pro'),
  );
  assert.equal(store.today(NEXT).spent, 0.3);
  assert.equal(store.today(NEXT).saved, 8.7);
  assert.equal(store.today(NEXT).calls, 1);
  assert.equal(store.today(PEAK).calls, 2); // previous day untouched

  // recent is newest-first and independent of the after() cursor.
  assert.deepEqual(store.recent(2).map((h) => h.seq), [3, 2]);
  assert.equal(store.recent().length, 3);
  assert.equal(store.recent(0).length, 0);
  assert.deepEqual(store.after(2).map((h) => h.seq), [3]);
  assert.equal(store.recent().length, 3);
});

test('hit store buffer holds up to 128 recent hits and feed exposes today/recent', () => {
  const store = createHitStore();
  for (let i = 1; i <= 140; i++) store.record('s', ev(i));
  assert.equal(store.recent(200).length, 128);
  assert.equal(store.recent(200)[0].seq, 140);
  assert.equal(store.recent(200)[127].seq, 13);
  assert.equal(store.after(0, 200).length, 128);
});

test('balance cache quotes live deductions and refreshes by TTL', async () => {
  let t = OFF;
  let spent = 0;
  let calls = 0;
  let amount = 100;
  const ctx = {
    get: (name) => (name === 'credentials' ? { resolve: async () => ({ value: 'sk-test' }) } : undefined),
  };
  const fetchImpl = async () => {
    calls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({ balance_infos: [{ currency: 'CNY', total_balance: String(amount) }] }),
    };
  };
  const cache = createBalanceCache(ctx, () => spent, { now: () => t, fetch: fetchImpl });
  assert.equal(cache.quote(0), null); // first quote kicks off the fetch
  await cache.refresh(); // await the in-flight refresh
  let q = cache.quote(0);
  assert.equal(q.currency, 'CNY');
  assert.equal(q.value, 100);
  assert.equal(calls, 1);

  spent = 1.5;
  q = cache.quote(0.25);
  assert.equal(q.value, 98.25); // 100 - settled 1.5 - live 0.25
  assert.equal(cache.quote(0).value, 98.5);
  assert.equal(calls, 1); // within TTL: no refetch

  t += 21000;
  amount = 90;
  cache.quote(0); // TTL expired → background refresh
  await cache.refresh();
  assert.equal(calls, 2);
  q = cache.quote(0);
  assert.equal(q.value, 90); // fresh anchor, spentAt = 1.5
  spent = 2;
  assert.equal(cache.quote(0.2).value, 89.3);
});

test('balance falls back to the DeepSeek account when no API key is configured', async () => {
  const ctx = {
    get(name) {
      if (name === 'credentials') return { resolve: async () => null };
      if (name === 'deepseekAccount') {
        return {
          getBalance: async () => ({
            status: 'ready',
            value: [{ currency: 'CNY', balance: 20 }],
            bonusWallets: [{ currency: 'CNY', balance: 5 }],
          }),
        };
      }
      return undefined;
    },
  };
  const cache = createBalanceCache(ctx, () => 0, {
    now: () => OFF,
    fetch: async () => {
      throw new Error('fetch must not be called without an API key');
    },
  });
  cache.quote(0);
  await cache.refresh();
  const q = cache.quote(0);
  assert.equal(q.value, 25);
  assert.equal(q.currency, 'CNY');
});

test('stream tracker estimates tokens, rate and live cost', () => {
  let t = OFF; // 20:00 Beijing → off-peak
  const tracker = createStreamTracker({ now: () => t });
  const tap = tracker.begin({ model: 'deepseek-flash', sessionId: 's1' });
  assert.deepEqual(tracker.snapshot(t), []); // nothing streamed yet
  tap.chunk({ type: 'text-delta', text: 'a'.repeat(400) }); // 100 tok
  t += 1000;
  tap.chunk({ type: 'reasoning-delta', text: 'b'.repeat(400) }); // +100 tok
  tap.chunk({ type: 'tool-call-delta', argumentsDelta: 'c'.repeat(400) }); // +100 tok
  t += 1000;
  const snap = tracker.snapshot(t);
  assert.equal(snap.length, 1);
  const s = snap[0];
  assert.equal(s.model, 'deepseek-flash');
  assert.equal(s.tokens, 300);
  assert.equal(s.tokPerSec, 150);
  assert.equal(s.peak, false);
  assert.equal(s.outPrice, 4);
  assert.equal(s.estCost, 0.0012); // 300 / 1e6 * 4
  tap.end();
  assert.deepEqual(tracker.snapshot(t), []);
});

test('apply registers an authenticated exact route, forwards chunks and serves feed', async () => {
  const handlers = {};
  const routes = [];
  const effects = [];
  const ctx = {
    on(event, cb) {
      handlers[event] = cb;
      return () => {};
    },
    effect(fn, label) {
      effects.push(label);
      fn();
    },
    webServer: {
      register(route) {
        routes.push(route);
        return () => {};
      },
    },
  };
  apply(ctx);
  assert.equal(routes.length, 1);
  assert.equal(routes[0].kind, 'exact');
  assert.equal(routes[0].path, ROUTE);
  assert.equal(routes[0].auth, 'required');
  assert.equal(typeof handlers['session/event'], 'function');
  assert.equal(typeof handlers['llm/stream'], 'function');

  handlers['session/event']({ header: { id: 's1' } }, ev(7));

  const feed = () => {
    let out = '';
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      end(body) {
        out += body === undefined ? '' : String(body);
      },
    };
    routes[0].handler({ method: 'GET', url: ROUTE + '?after=0' }, res);
    return JSON.parse(out);
  };

  let data = feed();
  assert.equal(data.ok, true);
  assert.equal(data.seq, 1);
  assert.equal(data.hits.length, 1);
  assert.equal(data.hits[0].cost, 2);
  assert.ok(Array.isArray(data.live));
  assert.equal(data.market.flashOut >= 4, true);
  assert.ok(data.today && typeof data.today === 'object');
  assert.equal(typeof data.today.spent, 'number');
  assert.ok(Array.isArray(data.recent));
  assert.equal(data.recent.length, 1);
  assert.equal(data.recent[0].seq, 1);
  assert.ok('balance' in data); // no credentials service in the fake ctx

  // Exercise the waterfall wrapper with a stream that yields one chunk at a time.
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const inner = (async function* () {
    yield { type: 'text-delta', text: 'x'.repeat(4000) };
    await gate;
    yield { type: 'finish', reason: 'completed' };
  })();
  const wrapped = handlers['llm/stream'](
    { model: 'deepseek-flash', provider: 'deepseek-account', sessionId: 's1' },
    () => inner,
  );
  const it = wrapped[Symbol.asyncIterator]();
  const first = await it.next();
  assert.equal(first.value.type, 'text-delta');
  data = feed();
  assert.equal(data.live.length, 1);
  assert.ok(data.live[0].tokens >= 999);
  assert.ok(data.live[0].estCost > 0);
  release();
  const second = await it.next();
  assert.equal(second.value.type, 'finish');
  assert.equal((await it.next()).done, true);
  data = feed();
  assert.equal(data.live.length, 0);

  // Non-GET
  const res405 = { statusCode: 200, end() {} };
  routes[0].handler({ method: 'POST', url: ROUTE }, res405);
  assert.equal(res405.statusCode, 405);

  // bad cursor
  const res400 = { statusCode: 200, end() {} };
  routes[0].handler({ method: 'GET', url: ROUTE + '?after=-1' }, res400);
  assert.equal(res400.statusCode, 400);
});
