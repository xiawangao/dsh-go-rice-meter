// Host half for dsh-go-rice-meter.
//
//   GET /dsh-go-rice-meter/feed?after=N
//     → { ok, now, seq, hits: [...], live: [...], market: { peak, flashOut, proOut, ... } }
//
// hits:   one entry per finished model call (`assistant/message` with usage),
//         priced with the DeepSeek official CNY table (off-peak / peak ×2).
// live:   active main-agent streams tapped through the `llm/stream` waterfall.
//         Output tokens are estimated from streamed characters (4 chars ≈ 1
//         token — the same heuristic dsh-token-meter uses) and priced with the
//         current peak/off-peak output rate, so the client can tick money in
//         real time. The finished call then settles against the real usage.
// Nothing is persisted; both buffers live in memory for this engine run.
import { beijingDay, isPeakTime, nextPeakChangeAt } from './peak.js';

export const name = 'dsh-go-rice-meter';
export const inject = ['webServer'];

export const ROUTE = '/dsh-go-rice-meter/feed';
const MAX_HITS = 128;
const MAX_SEEN = 256;
const CHARS_PER_TOKEN = 4;
const BALANCE_URL = 'https://api.deepseek.com/user/balance';
const BALANCE_TIMEOUT_MS = 8000;
const ACCOUNT_TIMEOUT_MS = 5000;
const BALANCE_TTL_MS = 20000;
const BALANCE_RETRY_MS = 8000;

// CNY per million tokens, [off-peak, peak].
// deepseek-flash (2026-09-19 schedule): hit 0.02/0.04 · miss 1/2 · output 4/8.
export const PRICES = {
  flash: { hit: [0.02, 0.04], miss: [1, 2], out: [4, 8] },
  pro: { hit: [0.15, 0.3], miss: [4.5, 9], out: [13.5, 27] },
};

const CAP_TOKENS = 1e9; // a single call above a billion tokens is a bad report
const n = (value) => {
  const v = Number(value);
  return Number.isFinite(v) && v > 0 ? Math.min(v, CAP_TOKENS) : 0;
};

export function usageParts(usage) {
  const u = usage && typeof usage === 'object' ? usage : {};
  return {
    hit: n(u.cacheReadTokens),
    // Uncached input, plus cache writes billed at the miss rate: DeepSeek has
    // no separate cache-write price, and its own usage usually reports 0 here.
    miss: n(u.inputTokens) + n(u.cacheWriteTokens),
    out: n(u.outputTokens),
  };
}

export function priceFor(model) {
  return /pro/i.test(String(model || '')) ? PRICES.pro : PRICES.flash;
}

/** CNY cost of one usage blob at a given instant (ms). */
export function costOf(usage, model, timeMs) {
  const price = priceFor(model);
  const parts = usageParts(usage);
  const idx = isPeakTime(Math.floor(Number(timeMs) / 1000)) ? 1 : 0;
  const cost =
    (parts.hit / 1e6) * price.hit[idx] +
    (parts.miss / 1e6) * price.miss[idx] +
    (parts.out / 1e6) * price.out[idx];
  return Number(cost.toFixed(8));
}

/** Current market: peak/off-peak flag and the per-million output prices. */
export function marketInfo(at) {
  const sec = Math.floor(Number(at) / 1000);
  const peak = isPeakTime(sec);
  const idx = peak ? 1 : 0;
  const next = nextPeakChangeAt(sec);
  return {
    peak,
    flashOut: PRICES.flash.out[idx],
    proOut: PRICES.pro.out[idx],
    flashHit: PRICES.flash.hit[idx],
    flashMiss: PRICES.flash.miss[idx],
    nextChangeAt: next === null ? null : next * 1000,
  };
}

/**
 * In-memory ring buffer of finished calls. `record(sessionId, event)` is
 * called from `session/event`; `after(cursor)` returns the next batch.
 */
export function createHitStore(options = {}) {
  const limit = Number.isFinite(options.limit) ? Math.max(1, Math.floor(options.limit)) : MAX_HITS;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const hits = [];
  const seen = new Set();
  const days = new Map();
  let seq = 0;
  let spent = 0;

  const round8 = (value) => Number((Number(value) || 0).toFixed(8));

  return {
    record(sessionId, event) {
      if (!sessionId || !event || typeof event !== 'object') return null;
      if (event.type !== 'assistant/message') return null;
      const data = event.data || {};
      const usage = data.usage;
      if (!usage || typeof usage !== 'object') return null;
      const model =
        (data.message && data.message.source && data.message.source.model) ||
        data.model ||
        '';
      const time = Number.isFinite(event.time) ? Number(event.time) : now();
      const cost = costOf(usage, model, time);
      if (!(cost > 0)) return null;

      if (event.seq !== undefined && event.seq !== null) {
        const key = `${sessionId}:${event.seq}`;
        if (seen.has(key)) return null;
        seen.add(key);
        if (seen.size > MAX_SEEN) seen.delete(seen.values().next().value);
      }

      const parts = usageParts(usage);
      const price = priceFor(model);
      const peak = isPeakTime(Math.floor(time / 1000));
      const priceIdx = peak ? 1 : 0;
      // Cache-saving estimate: hit tokens would have cost the miss rate.
      const saved = (parts.hit / 1e6) * (price.miss[priceIdx] - price.hit[priceIdx]);
      seq += 1;
      const hit = {
        seq,
        ts: time,
        cost,
        model: String(model).slice(0, 48),
        hit: parts.hit,
        miss: parts.miss,
        out: parts.out,
        peak,
        saved: round8(saved),
      };
      hits.push(hit);
      if (hits.length > limit) hits.splice(0, hits.length - limit);
      spent += cost;

      const day = beijingDay(time);
      if (day) {
        let bucket = days.get(day);
        if (!bucket) {
          bucket = { day, spent: 0, calls: 0, hit: 0, miss: 0, out: 0, saved: 0 };
          days.set(day, bucket);
          if (days.size > 32) days.delete(days.keys().next().value);
        }
        bucket.spent += cost;
        bucket.calls += 1;
        bucket.hit += parts.hit;
        bucket.miss += parts.miss;
        bucket.out += parts.out;
        bucket.saved += saved;
      }
      return hit;
    },

    /** Cumulative CNY cost of every hit recorded since this engine run. */
    totalSpent() {
      return Number(spent.toFixed(8));
    },

    /** Hits with seq > cursor, oldest first, at most `max` of them. */
    after(cursor, max = 32) {
      const floor = Number.isFinite(Number(cursor)) ? Number(cursor) : 0;
      const out = [];
      for (const hit of hits) {
        if (hit.seq > floor) {
          out.push(hit);
          if (out.length >= max) break;
        }
      }
      return out;
    },

    latest() {
      return seq;
    },

    /** Beijing-day aggregate for the day containing `at` (default: now). */
    today(at) {
      const t = Number.isFinite(Number(at)) ? Number(at) : now();
      const day = beijingDay(t);
      const b = days.get(day);
      if (!b) return { day, spent: 0, calls: 0, hit: 0, miss: 0, out: 0, saved: 0 };
      return {
        day,
        spent: round8(b.spent),
        calls: b.calls,
        hit: b.hit,
        miss: b.miss,
        out: b.out,
        saved: round8(b.saved),
      };
    },

    /** Newest-first slice of the ring buffer, independent of any cursor. */
    recent(max = 12) {
      const cap = Number.isFinite(Number(max)) ? Math.max(0, Math.floor(Number(max))) : 12;
      if (cap === 0) return [];
      return hits.slice(Math.max(0, hits.length - cap)).reverse();
    },
  };
}

/**
 * Live tap on in-flight model streams. `begin(options)` returns a handle whose
 * `chunk()` counts streamed output characters and whose `end()` removes it.
 */
export function createStreamTracker(options = {}) {
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const active = new Map();
  let seq = 0;

  function sample(state, t) {
    const list = state.samples;
    if (!list.length || t - list[list.length - 1].t >= 100) list.push({ t, chars: state.chars });
    // Keep a ~2.5 s sliding window plus one anchor right before it.
    while (list.length > 2 && t - list[1].t > 2500) list.shift();
  }

  return {
    begin(opts) {
      const start = now();
      const model = String((opts && opts.model) || '');
      const state = {
        id: ++seq,
        model,
        provider: String((opts && opts.provider) || ''),
        sessionId: opts && opts.sessionId ? String(opts.sessionId) : '',
        start,
        peak: isPeakTime(Math.floor(start / 1000)),
        chars: 0,
        samples: [{ t: start, chars: 0 }],
      };
      active.set(state.id, state);
      return {
        chunk(chunk) {
          if (!chunk || typeof chunk !== 'object') return;
          let size = 0;
          if (chunk.type === 'text-delta' || chunk.type === 'reasoning-delta') {
            size = String(chunk.text || '').length;
          } else if (chunk.type === 'tool-call-delta') {
            size = String(chunk.argumentsDelta || '').length;
          } else {
            return;
          }
          if (size <= 0) return;
          state.chars = Math.min(CAP_TOKENS * CHARS_PER_TOKEN, state.chars + size);
          sample(state, now());
        },
        end() {
          active.delete(state.id);
        },
      };
    },

    snapshot(at) {
      const t = Number.isFinite(Number(at)) ? Number(at) : now();
      const out = [];
      for (const state of active.values()) {
        if (state.chars <= 0) continue;
        const elapsed = Math.max(0.25, (t - state.start) / 1000);
        let rate = 0;
        const samples = state.samples.slice();
        if (!samples.length || t - samples[samples.length - 1].t >= 100) {
          samples.push({ t, chars: state.chars });
        }
        if (samples.length >= 2) {
          const first = samples[0];
          const last = samples[samples.length - 1];
          const dt = Math.max(0.1, (last.t - first.t) / 1000);
          if (dt >= 0.7) rate = (last.chars - first.chars) / CHARS_PER_TOKEN / dt;
          else rate = state.chars / CHARS_PER_TOKEN / elapsed;
        } else {
          rate = state.chars / CHARS_PER_TOKEN / elapsed;
        }
        const tokens = state.chars / CHARS_PER_TOKEN;
        const price = priceFor(state.model);
        const outPrice = state.peak ? price.out[1] : price.out[0];
        out.push({
          id: state.id,
          model: state.model,
          sessionId: state.sessionId,
          startedAt: state.start,
          tokens: Math.round(tokens * 10) / 10,
          tokPerSec: Math.round(Math.max(0, rate) * 10) / 10,
          estCost: Number(((tokens * outPrice) / 1e6).toFixed(8)),
          peak: state.peak,
          outPrice,
          elapsedMs: Math.max(0, Math.round(t - state.start)),
        });
      }
      return out;
    },
  };
}

function num(value) {
  const v = Number(value);
  return Number.isFinite(v) ? v : null;
}

async function resolveKey(ctx) {
  try {
    const credentials = typeof ctx?.get === 'function' ? ctx.get('credentials') : null;
    if (!credentials || typeof credentials.resolve !== 'function') return null;
    const cred = await credentials.resolve('DEEPSEEK_API_KEY');
    return cred && typeof cred.value === 'string' && cred.value !== '' ? cred.value : null;
  } catch {
    return null;
  }
}

async function fetchKeyBalance(key, fetchImpl) {
  if (typeof fetchImpl !== 'function') return { ok: false, error: 'no fetch' };
  let res;
  try {
    res = await fetchImpl(BALANCE_URL, {
      headers: { Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(BALANCE_TIMEOUT_MS),
    });
  } catch (err) {
    return { ok: false, error: 'balance request failed: ' + String((err && err.message) || err).slice(0, 80) };
  }
  if (!res.ok) return { ok: false, error: 'balance HTTP ' + res.status };
  let data;
  try {
    data = await res.json();
  } catch {
    return { ok: false, error: 'balance response is not JSON' };
  }
  const infos = Array.isArray(data && data.balance_infos) ? data.balance_infos : [];
  const wallet = (info) => (info && info.total_balance !== undefined ? Number(info.total_balance) : NaN);
  const info =
    infos.find((w) => w && w.currency === 'CNY' && wallet(w) > 0) ||
    infos.find((w) => wallet(w) > 0) ||
    infos.find((w) => w && w.currency === 'CNY') ||
    infos[0];
  if (!info || !Number.isFinite(wallet(info))) return { ok: false, error: 'unexpected balance payload' };
  return { ok: true, totalBalance: Number(wallet(info).toFixed(6)), currency: String(info.currency || 'CNY').toUpperCase() };
}

/** DSH DeepSeek account route: recharge + bonus wallets, like the whale widget. */
async function fetchAccountBalance(ctx) {
  let account = null;
  try {
    account = typeof ctx?.get === 'function' ? ctx.get('deepseekAccount') : null;
  } catch {
    account = null;
  }
  if (!account || typeof account.getBalance !== 'function') return { ok: false, error: 'no deepseekAccount service' };
  const meta = {
    version: String(process.env.DSH_CLIENT_VERSION || process.env.DSH_VERSION || '') || 'unknown',
    locale: String(process.env.DSH_LOCALE || '') || 'zh_CN',
    timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
  };
  let result;
  try {
    result = await Promise.race([
      account.getBalance(meta),
      new Promise((resolve) => {
        const timer = setTimeout(() => resolve('__timeout__'), ACCOUNT_TIMEOUT_MS);
        if (timer.unref) timer.unref();
      }),
    ]);
  } catch {
    return { ok: false, error: 'account balance failed' };
  }
  if (result === '__timeout__') return { ok: false, error: 'account balance timeout' };
  if (!result) return { ok: false, error: 'DeepSeek account not signed in' };
  if (result.status !== 'ready') return { ok: false, error: 'account balance not ready' };
  const usable = (list) => (Array.isArray(list) ? list : []).filter((w) => w && num(w.balance) !== null);
  const wallets = usable(result.value).concat(usable(result.bonusWallets));
  if (wallets.length === 0) return { ok: false, error: 'no balance wallet' };
  const curOf = (w) => String((w && w.currency) || 'CNY').toUpperCase();
  const nonzero = wallets.filter((w) => Number(w.balance) > 0);
  const currency = curOf(nonzero.find((w) => curOf(w) === 'CNY') || nonzero[0] || wallets.find((w) => curOf(w) === 'CNY') || wallets[0]);
  const total = wallets.filter((w) => curOf(w) === currency).reduce((sum, w) => sum + Number(w.balance), 0);
  return { ok: true, totalBalance: Number(total.toFixed(6)), currency };
}

/** API key first, then the signed-in DeepSeek account. */
async function resolveBalance(ctx, fetchImpl) {
  const key = await resolveKey(ctx);
  if (key) {
    const direct = await fetchKeyBalance(key, fetchImpl);
    if (direct.ok) return direct;
    const account = await fetchAccountBalance(ctx);
    if (account.ok) return account;
    return { ok: false, error: direct.error + '; ' + (account.error || 'account unavailable') };
  }
  return fetchAccountBalance(ctx);
}

/**
 * Cached balance anchor. `quote(liveSum)` deducts every settled hit after the
 * anchor plus the live output estimate, so the balance ticks down in real time;
 * the API value is refreshed in the background every TTL.
 */
export function createBalanceCache(ctx, getSpent, options = {}) {
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const fetchImpl = options.fetch || globalThis.fetch;
  let anchor = null;
  let lastError = null;
  let lastAttempt = 0;
  let inflight = null;

  async function refresh() {
    if (inflight) return inflight;
    lastAttempt = now();
    inflight = (async () => {
      try {
        const result = await resolveBalance(ctx, fetchImpl);
        if (result.ok) {
          // spentAt is taken when the answer arrives: the API figure is assumed
          // to include everything spent up to this moment.
          anchor = { balance: result.totalBalance, currency: result.currency, at: now(), spentAt: Number(getSpent()) || 0 };
          lastError = null;
        } else {
          lastError = result.error || 'balance unavailable';
        }
      } catch (err) {
        lastError = String((err && err.message) || err).slice(0, 120);
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  }

  return {
    refresh,
    quote(liveSum) {
      const t = now();
      if (!anchor || t - anchor.at >= BALANCE_TTL_MS) {
        const wait = anchor ? BALANCE_RETRY_MS : 500;
        if (!inflight && t - lastAttempt >= wait) refresh();
      }
      if (!anchor) return null;
      const settled = Number(getSpent()) || 0;
      const spentSince = Math.max(0, settled - anchor.spentAt);
      const live = Number(liveSum);
      const deducted = spentSince + (Number.isFinite(live) && live > 0 ? live : 0);
      return {
        currency: anchor.currency,
        value: Number(Math.max(0, anchor.balance - deducted).toFixed(6)),
        fetchedAt: anchor.at,
        stale: t - anchor.at >= BALANCE_TTL_MS,
        error: lastError || undefined,
      };
    },
  };
}

function json(res, body) {
  try {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
  } catch {
    // older response shims
  }
  res.end(JSON.stringify(body));
}

function warn(ctx, message) {
  try {
    if (typeof ctx.logger?.warn === 'function') ctx.logger.warn('dsh-go-rice-meter: ' + message);
  } catch {
    // ignore
  }
}

export function apply(ctx) {
  const store = createHitStore();
  const streams = createStreamTracker();
  const balance = createBalanceCache(ctx, () => store.totalSpent());

  try {
    ctx.on('session/event', (session, event) => {
      // 0.3 sessions carry `header.id`; older shapes exposed `id` directly.
      const id = session && ((session.header && session.header.id) || session.id);
      store.record(id, event);
    });
  } catch (error) {
    warn(ctx, 'session events unavailable: ' + String((error && error.message) || error));
  }

  // Tap every main-agent model stream so money can tick while tokens arrive.
  // Observation only: tracker failures must never break or delay a model stream.
  try {
    ctx.on('llm/stream', (options, next) => {
      if (typeof next !== 'function') return undefined;
      const inner = next();
      try {
        if (!inner || typeof inner[Symbol.asyncIterator] !== 'function') return inner;
        if (options && options.purpose !== undefined) return inner; // title/compaction calls: no live tick
        const tap = streams.begin(options || {});
        return (async function* () {
          try {
            for await (const chunk of inner) {
              try {
                tap.chunk(chunk);
              } catch {
                // ignore
              }
              yield chunk;
            }
          } finally {
            try {
              tap.end();
            } catch {
              // ignore
            }
          }
        })();
      } catch {
        return inner;
      }
    });
  } catch (error) {
    warn(ctx, 'llm/stream unavailable: ' + String((error && error.message) || error));
  }

  const handler = (req, res) => {
    if (String((req && req.method) || 'GET').toUpperCase() !== 'GET') {
      res.statusCode = 405;
      res.end('method not allowed');
      return;
    }
    let after = 0;
    try {
      const url = new URL(String((req && req.url) || '/'), 'http://localhost');
      const raw = url.searchParams.get('after');
      if (raw !== null) {
        const value = Number(raw);
        if (!Number.isFinite(value) || value < 0) {
          res.statusCode = 400;
          res.end('bad after');
          return;
        }
        after = Math.floor(value);
      }
    } catch {
      res.statusCode = 400;
      res.end('bad request');
      return;
    }
    const at = Date.now();
    const live = streams.snapshot(at);
    let liveSum = 0;
    for (const item of live) liveSum += Number(item.estCost) || 0;
    json(res, {
      ok: true,
      now: at,
      seq: store.latest(),
      hits: store.after(after),
      recent: store.recent(12),
      today: store.today(at),
      live,
      market: marketInfo(at),
      balance: balance.quote(liveSum),
    });
  };

  // 0.3 WebServer routes carry an `auth` policy; default is "required".
  const route = { kind: 'exact', path: ROUTE, auth: 'required', handler };
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => ctx.webServer.register(route), 'dsh-go-rice-meter: feed route');
  } else {
    ctx.webServer.register(route);
  }
}
