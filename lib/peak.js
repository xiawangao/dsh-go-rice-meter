// Peak / off-peak windows in Beijing time (DeepSeek billing).
// Adapted (MIT) from dsh-go-whale-widget-gqxported lib/peak.js, which in turn
// took it from dsh-go-balance/lib/pricing.js. Keep the holiday table current:
// every November, add next year's public holidays to HOLIDAY_VALLEY.
//
// Timeline: 2026-08-17 peak pricing starts · 2026-08-23 weekends off-peak all
// day · 2026-09-19 public holidays off-peak all day.

export const PEAK_HOURS = [
  [9, 12],
  [14, 18],
]

const WEEKEND_VALLEY_FROM_SEC = Math.floor(Date.UTC(2026, 7, 22, 16, 0, 0) / 1000)
const HOLIDAY_VALLEY_FROM_SEC = Math.floor(Date.UTC(2026, 8, 18, 16, 0, 0) / 1000)

const HOLIDAY_VALLEY = {
  '2026-01-01': 1, '2026-01-02': 1, '2026-01-03': 1,
  '2026-02-15': 1, '2026-02-16': 1, '2026-02-17': 1, '2026-02-18': 1, '2026-02-19': 1,
  '2026-02-20': 1, '2026-02-21': 1, '2026-02-22': 1, '2026-02-23': 1,
  '2026-04-04': 1, '2026-04-05': 1, '2026-04-06': 1,
  '2026-05-01': 1, '2026-05-02': 1, '2026-05-03': 1, '2026-05-04': 1, '2026-05-05': 1,
  '2026-06-19': 1, '2026-06-20': 1, '2026-06-21': 1,
  '2026-09-25': 1, '2026-09-26': 1, '2026-09-27': 1,
  '2026-10-01': 1, '2026-10-02': 1, '2026-10-03': 1, '2026-10-04': 1,
  '2026-10-05': 1, '2026-10-06': 1, '2026-10-07': 1,
}

const beijingDateOf = (sec) => new Date(Number(sec) * 1000 + 8 * 3600 * 1000).toISOString().slice(0, 10)

/** Beijing calendar day of an epoch-ms instant ("2026-12-17"). */
export function beijingDay(timeMs = Date.now()) {
  const n = Number(timeMs)
  if (!Number.isFinite(n)) return ''
  return new Date(n + 8 * 3600 * 1000).toISOString().slice(0, 10)
}

export function isPeakTime(timeSec) {
  const n = Number(timeSec)
  if (!Number.isFinite(n)) return false
  const bj = new Date(n * 1000 + 8 * 3600 * 1000)
  if (n >= WEEKEND_VALLEY_FROM_SEC) {
    const dow = bj.getUTCDay()
    if (dow === 0 || dow === 6) return false
  }
  if (n >= HOLIDAY_VALLEY_FROM_SEC && HOLIDAY_VALLEY[beijingDateOf(n)] === 1) return false
  const hour = bj.getUTCHours()
  for (const [start, end] of PEAK_HOURS) {
    if (hour >= start && hour < end) return true
  }
  return false
}

/**
 * Next peak/off-peak flip at or after `timeSec` (epoch seconds), scanning up
 * to 12 days ahead; returns null when none is found (invalid input).
 */
export function nextPeakChangeAt(timeSec) {
  const n = Number(timeSec)
  if (!Number.isFinite(n)) return null
  const current = isPeakTime(n)
  const day0 = Math.floor((n + 8 * 3600) / 86400) * 86400
  for (let d = 0; d <= 12; d++) {
    for (const edge of [0, 9, 12, 14, 18]) {
      const candidate = day0 + d * 86400 + edge * 3600 - 8 * 3600
      if (candidate <= n) continue
      if (isPeakTime(candidate) !== current) return candidate
    }
  }
  return null
}
