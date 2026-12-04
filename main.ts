// BTC Ledger bot: breakout trend-following on BTC-quoted alt prices.
//
// Each asset (ETH, SOL, RAY) is traded against BTC on its own signal. The bot
// watches the asset's BTC-quoted closes and buys a breakout: a close more than
// 1% above the highest close of the previous 16 candles (four hours), which in
// a flat market almost never happens and in a real rally happens early. It
// sizes each buy at 33% of total holdings, so three assets together commit at
// most 99%. It sells on a 4% trailing stop below the peak since entry, on a 4%
// stop below the entry price, or when the close falls under the 48-candle
// average — whichever comes first — because the score multiplies the final BTC
// by one minus the worst drawdown, so giving back a rally costs as much as
// missing one. After a sell it waits until the short average has fallen back
// under the long average before it may buy that asset again, so a stopped-out
// trade is not bought straight back into the same move.
//
// The harness sends no balance information, so the bot keeps its own ledger:
// the BTC balance, each position's quantity, the latest close per asset, and
// the orders still waiting to fill. An order decided on one candle fills at
// the next candle's open, so when a line arrives the bot first settles any
// waiting order for that asset at this line's open, then decides on the line.
// Every decision is a deterministic function of the candle lines seen so far:
// no randomness, no clock, no network, no files at runtime.

import * as readline from 'node:readline';

// --- Strategy parameters ---
const SHORT_LEN = 6; // short moving-average window, in candles (re-arming only)
const LONG_LEN = 48; // long moving-average window, in candles (trend exit)
const BREAKOUT_LEN = 16; // lookback for the highest close a breakout must beat
const BREAKOUT_MARGIN = 0.01; // close must beat that high by this much to buy
const SELL_MARGIN = 0.002; // close under the long average by this much to sell
const STOP_LOSS = 0.04; // sell if the close falls this far below the entry price
const TRAIL_STOP = 0.04; // sell if the close falls this far below the peak since entry
const BUY_PCT = 33; // percent of total holdings spent per buy

// --- Ledger constants (mirror the harness rules) ---
const PBTC = 10n ** 12n; // pBTC per BTC, and quantity units per whole asset unit
const START_PBTC = PBTC;
const FEE_NUM = 9970n; // 0.3% fee: the fill keeps 9970 of every 10000
const FEE_DEN = 10000n;

const afterFee = (x: bigint): bigint => (x * FEE_NUM) / FEE_DEN;
const valueOf = (qty: bigint, price: bigint): bigint => (qty * price) / PBTC;

interface PendingOrder {
  asset: string;
  side: 'buy' | 'sell';
  amount: bigint; // buy: pBTC spend; sell: quantity in 10^-12 units
  step: number;
}

interface AssetState {
  closes: number[]; // BTC-quoted closes, newest last, as floats
  entryPrice: number; // close at which the current position was opened (0 = none)
  peakPrice: number; // highest close since the current position was opened
  armed: boolean; // may buy again only after the short average resets under the long one
}

const ASSETS = ['ETH', 'SOL', 'RAY'];

let btc = START_PBTC;
const qty = new Map<string, bigint>(ASSETS.map((a) => [a, 0n]));
const latest = new Map<string, bigint>();
const pending: PendingOrder[] = [];
const state = new Map<string, AssetState>(
  ASSETS.map((a) => [a, { closes: [], entryPrice: 0, peakPrice: 0, armed: true }]),
);
let stepIdx = -1;
let lastT = -1;

function pendingBuySpend(): bigint {
  let s = 0n;
  for (const p of pending) if (p.side === 'buy') s += p.amount;
  return s;
}

function pendingSellQty(asset: string): bigint {
  let s = 0n;
  for (const p of pending) if (p.side === 'sell' && p.asset === asset) s += p.amount;
  return s;
}

// Total holdings as the harness sees them, estimated conservatively from our
// settled ledger: spends already committed to waiting buys are taken out of
// the BTC side, and quantities promised to waiting sells are taken out of the
// position side, so a buy we size here never overcommits the balance.
function totalHoldings(): bigint {
  let e = btc - pendingBuySpend();
  for (const a of ASSETS) {
    const q = qty.get(a)! - pendingSellQty(a);
    if (q > 0n) {
      const c = latest.get(a);
      if (c !== undefined) e += valueOf(q, c);
    }
  }
  return e;
}

function mean(xs: number[]): number {
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

// Settle a waiting order for this asset at this line's open: the harness fills
// every order of the previous step at the next candle's open, before sending
// the step's first line, so by the time we see the asset's own line we know
// its fill price.
function applyPending(asset: string, open: bigint): void {
  for (let i = pending.length - 1; i >= 0; i--) {
    const p = pending[i];
    if (p.asset !== asset) continue;
    if (p.side === 'buy') {
      const q = (afterFee(p.amount) * PBTC) / open;
      if (q > 0n) {
        btc -= p.amount;
        qty.set(asset, qty.get(asset)! + q);
      }
    } else {
      const gross = valueOf(p.amount, open);
      btc += afterFee(gross);
      qty.set(asset, qty.get(asset)! - p.amount);
    }
    pending.splice(i, 1);
  }
}

function decide(asset: string, closeNum: number): string {
  const st = state.get(asset)!;
  const closes = st.closes;
  if (closes.length < LONG_LEN) return '{"action":"hold"}';
  const shortAvg = mean(closes.slice(-SHORT_LEN));
  const longAvg = mean(closes.slice(-LONG_LEN));
  const held = qty.get(asset)! - pendingSellQty(asset) > 0n;

  if (!held) {
    // Re-arm only once the short average has fallen back under the long one,
    // so a stopped-out exit cannot be bought straight back into the same move.
    if (shortAvg < longAvg) st.armed = true;
    if (!st.armed) return '{"action":"hold"}';
    // Breakout: this close beats every close of the previous 16 candles by
    // more than 1%. In a flat market the 16-candle high creeps up with the
    // price, so a 1% jump over it means a real move is starting.
    const prev = closes.slice(-BREAKOUT_LEN - 1, -1);
    let high = 0;
    for (const x of prev) if (x > high) high = x;
    if (closeNum > high * (1 + BREAKOUT_MARGIN)) {
      const e = totalHoldings();
      const spend = (e * BigInt(BUY_PCT)) / 100n;
      const available = btc - pendingBuySpend();
      if (spend <= 0n || spend > available) return '{"action":"hold"}';
      pending.push({ asset, side: 'buy', amount: spend, step: stepIdx });
      st.entryPrice = closeNum;
      st.peakPrice = closeNum;
      return `{"action":"buy","pct":${BUY_PCT}}`;
    }
    return '{"action":"hold"}';
  }

  // Holding: track the peak, then exit on the trailing stop, the stop below
  // the entry, or the close slipping under the long average.
  if (closeNum > st.peakPrice) st.peakPrice = closeNum;
  const trailHit = st.peakPrice > 0 && closeNum < st.peakPrice * (1 - TRAIL_STOP);
  const stopped = st.entryPrice > 0 && closeNum < st.entryPrice * (1 - STOP_LOSS);
  const trendDown = closeNum < longAvg * (1 - SELL_MARGIN);
  if (trailHit || stopped || trendDown) {
    const left = qty.get(asset)! - pendingSellQty(asset);
    if (left <= 0n) return '{"action":"hold"}';
    pending.push({ asset, side: 'sell', amount: left, step: stepIdx });
    st.entryPrice = 0;
    st.peakPrice = 0;
    st.armed = false;
    return '{"action":"sell","pct":100}';
  }
  return '{"action":"hold"}';
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on('line', (line: string) => {
  let msg: { asset: string; t: number; open: string; close: string };
  try {
    msg = JSON.parse(line);
  } catch {
    process.stdout.write('{"action":"hold"}\n');
    return;
  }
  const asset = msg.asset;
  if (!ASSETS.includes(asset)) {
    process.stdout.write('{"action":"hold"}\n');
    return;
  }
  if (msg.t !== lastT) {
    // A new step: orders decided two steps ago that never filled were
    // rejected for lack of a candle, so drop them from our ledger.
    stepIdx += 1;
    lastT = msg.t;
    for (let i = pending.length - 1; i >= 0; i--) {
      if (pending[i].step <= stepIdx - 2) pending.splice(i, 1);
    }
  }
  const open = BigInt(msg.open);
  const close = BigInt(msg.close);
  applyPending(asset, open);
  latest.set(asset, close);
  const st = state.get(asset)!;
  st.closes.push(Number(close));
  process.stdout.write(decide(asset, Number(close)) + '\n');
});
