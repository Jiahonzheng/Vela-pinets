import { ExecutionMarket, OHLCV } from '@luxalgo/vela/plugin';

/**
 * How a Vela market is described to PineTS: its bars as klines, the ticker its chart
 * series is addressed by, and its symbol facts. Pure functions, published as
 * `@luxalgo/vela-pinets/klines`, so only TYPE imports belong here: a value import of
 * `pinets` or Vela would make a host load the Pine runtime to convert an array.
 */
/** One bar in the shape PineTS reads. Times are Unix milliseconds. */
interface PineKline {
    openTime: number;
    open: number;
    high: number;
    low: number;
    close: number;
    /** 0 where the bar carries no volume. */
    volume: number;
    /** When the bar closes (exclusive). Absent where PineTS is left to apply its own default. */
    closeTime?: number;
}
/** OHLCV → PineTS kline shape (openTime-keyed). `bars` are oldest first; `tf` and `syminfo`
 *  are the series' own, and without them no bar gets an inferred `closeTime`.
 *  - On a tick timeframe (`1T`, `10T`, …), every bar before the newest is already closed
 *    and closes at the next bar's open (capped at `now` when supplied so clock skew or a
 *    same-millisecond burst never misses `barstate.isconfirmed`). The newest bar emits no
 *    `closeTime` (it is still forming until another bar opens). Any `closeTime` carried on
 *    input bars is ignored on tick timeframes.
 *  - On a time-based timeframe, a bar's valid explicit exclusive `closeTime` (finite and
 *    strictly greater than `bar.time`) takes precedence. Otherwise, a session-market
 *    syminfo provides the session close as `closeTime`; continuous markets (and W/M) emit
 *    none and the engine's `open + tf` net applies. */
declare function toKlines(bars: readonly (OHLCV & {
    closeTime?: number;
})[], tf?: string, syminfo?: unknown, now?: number): PineKline[];
/**
 * The ticker the CHART SERIES is addressed by — THE CHART TYPE IS THE TICKER, the single
 * channel through which PineTS learns it. On a bar-transforming style the chart's data
 * is its derived view, so the chart ticker is the EXTENDED ticker (`"SYM;heikinashi"`):
 * PineTS derives `chart.is_heikinashi` + the `syminfo.tickerid` suffix from it, and a
 * PLAIN same-symbol request becomes unambiguous — it can only mean STANDARD data
 * (routed through the gateway), never the in-memory view. Without this,
 * `security(ticker.standard(...), <chart tf>, …)` would collide with the chart series
 * and silently receive derived bars. Only the bar-transforming style matters — every
 * other Vela price style draws standard data.
 */
declare function chartTickerOf(market: ExecutionMarket): string;
/**
 * Where a series of klines ends: its last bar's close time, else that bar's open plus
 * the timeframe — the net PineTS itself applies to bars without a close time. Undefined
 * where neither is known (no bars, a weekly or monthly bar without a close time).
 */
declare function seriesEnd(klines: readonly PineKline[], tf: string | undefined): number | undefined;
/** True when PineTS is asking for the chart's own series (served in-memory) — addressed by {@link chartTickerOf}. */
declare function isChartSeries(sym: string | undefined, tf: string | undefined, market: ExecutionMarket, session?: string): boolean;
/** Pine's `syminfo` for the market's own symbol (`sym` omitted) or another one: the feed's
 *  `symbolInfo` for the former, a neutral placeholder built from the ticker for the latter
 *  and for a market that has none. */
declare function syminfoForSymbol(market: ExecutionMarket, sym?: string): Record<string, unknown>;

export { type PineKline, chartTickerOf, isChartSeries, seriesEnd, syminfoForSymbol, toKlines };
