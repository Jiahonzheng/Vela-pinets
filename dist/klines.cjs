'use strict';

// src/pinets/klines.ts
function sessionSpan(s) {
  if (typeof s !== "string") return null;
  const m = /^(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(s);
  if (!m) return null;
  return { start: Number(m[1]) * 60 + Number(m[2]), end: Number(m[3]) * 60 + Number(m[4]) };
}
var inSpan = (m, s) => s.start <= s.end ? m >= s.start && m < s.end : m >= s.start || m < s.end;
var tzOffsetCache = /* @__PURE__ */ new Map();
function wallMinuteOfDay(ts, tz) {
  const key = `${tz}:${Math.floor(ts / 36e5)}`;
  let off = tzOffsetCache.get(key);
  if (off == null) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(ts);
      const g = (t) => Number(parts.find((p) => p.type === t)?.value ?? NaN);
      off = Math.round((Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute")) - ts) / 6e4);
    } catch {
      off = NaN;
    }
    if (tzOffsetCache.size > 1e5) tzOffsetCache.clear();
    tzOffsetCache.set(key, off);
  }
  if (Number.isNaN(off)) return null;
  return ((Math.floor(ts / 6e4) + off) % 1440 + 1440) % 1440;
}
function tfMinutesFor(tf) {
  if (tf == null) return null;
  if (/^\d+$/.test(tf)) return Number(tf);
  if (/^1?D$/i.test(tf)) return 1440;
  return null;
}
function sessionCloser(bars, tf, syminfo) {
  const si = typeof syminfo === "object" && syminfo != null ? syminfo : null;
  const tfMin = tfMinutesFor(tf);
  const regular = sessionSpan(si?.session);
  const tz = typeof si?.timezone === "string" ? si.timezone : null;
  if (tfMin == null || regular == null || tz == null || bars.length === 0) return null;
  const extended = sessionSpan(si?.session_extended);
  let active = regular;
  if (extended) {
    for (const b of bars) {
      const m = wallMinuteOfDay(b.time, tz);
      if (m != null && !inSpan(m, regular) && inSpan(m, extended)) {
        active = extended;
        break;
      }
    }
  }
  return (openMs) => {
    const m = wallMinuteOfDay(openMs, tz);
    if (m == null || !inSpan(m, active)) return null;
    const untilEnd = (active.end - m + 1440) % 1440 || 1440;
    return openMs + Math.min(tfMin, untilEnd) * 6e4;
  };
}
function isTickTimeframe(tf) {
  if (tf == null) return false;
  const m = /^(\d*)\s*[tT]$/.exec(tf.trim());
  if (!m) return false;
  return m[1] === "" || parseInt(m[1], 10) >= 1;
}
function explicitCloseTime(bar) {
  const ct = bar.closeTime;
  return typeof ct === "number" && Number.isFinite(ct) && ct > bar.time ? ct : void 0;
}
function toKlines(bars, tf, syminfo, now) {
  const tick = isTickTimeframe(tf);
  let closer;
  return bars.map((b, i) => {
    const k = { openTime: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? 0 };
    let ct;
    if (tick) {
      const next = bars[i + 1];
      if (next) ct = now != null ? Math.min(next.time, now) : next.time;
    } else {
      ct = explicitCloseTime(b);
      if (ct === void 0) {
        if (closer === void 0) closer = sessionCloser(bars, tf, syminfo);
        ct = closer?.(b.time);
      }
    }
    if (ct != null) k.closeTime = ct;
    return k;
  });
}
function chartTickerOf(market) {
  return market.chartStyle === "heikinashi" ? `${market.symbol};heikinashi` : market.symbol;
}
function seriesEnd(klines, tf) {
  const last = klines[klines.length - 1];
  if (!last) return void 0;
  if (last.closeTime != null) return last.closeTime;
  const tfMin = tfMinutesFor(tf);
  return tfMin == null ? void 0 : last.openTime + tfMin * 6e4;
}
function isChartSeries(sym, tf, market, session) {
  return (sym == null || sym === chartTickerOf(market)) && (tf == null || tf === market.timeframe) && (session == null || session === market.session);
}
function syminfoForSymbol(market, sym) {
  const plain = sym ? sym.split(";")[0] : sym;
  return plain && plain !== market.symbol ? syminfoFor({ symbol: plain, timeframe: market.timeframe }) : syminfoFor(market);
}
function syminfoFor(market) {
  if (market.symbolInfo) return pineSyminfo(market.symbolInfo);
  const symbol = market.symbol;
  const base = symbol.replace(/(USDT|USDC|USD|PERP|BUSD)$/i, "") || symbol;
  return {
    ticker: symbol,
    tickerid: symbol,
    main_tickerid: symbol,
    description: symbol,
    prefix: "",
    root: symbol,
    type: "crypto",
    basecurrency: base,
    currency: "USD",
    timezone: "UTC",
    session: "regular",
    mintick: 0.01,
    minmove: 1,
    pointvalue: 1,
    pricescale: 100
  };
}
function pineSyminfo(info) {
  const declared = typeof info.volumetype === "string" && info.volumetype !== "";
  return info.volume === false && !declared ? { ...info, volumetype: "n/a" } : info;
}

exports.chartTickerOf = chartTickerOf;
exports.isChartSeries = isChartSeries;
exports.seriesEnd = seriesEnd;
exports.syminfoForSymbol = syminfoForSymbol;
exports.toKlines = toKlines;
