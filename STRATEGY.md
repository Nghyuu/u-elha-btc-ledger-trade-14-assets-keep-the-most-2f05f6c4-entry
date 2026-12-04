# Strategy: BTC Ledger bot

## Idea

Trade ETH, SOL and RAY against BTC with a breakout trend-following rule, and
protect the score's drawdown multiplier as hard as the final BTC. The score is
final BTC times one minus the worst drawdown, so a trade that gives back 5%
costs as much as one that never makes 5%. The bot therefore trades rarely,
only on a clear move, and exits fast when the move turns.

## Entry — 16-candle breakout

For each asset the bot keeps the history of its BTC-quoted closes. It buys
when the latest close is more than 1% above the highest close of the previous
16 candles (four hours). In a flat market the 16-candle high creeps up with
the price, so clearing it by 1% means a genuine move is starting; in the
practice window the three assets drifted within about 1% for two and a half
days and then rallied roughly 10% in the last twelve hours, and the rule sat
out the drift and caught the rally. No trade is taken before 48 candles of
history exist, so the long average used for exits is defined.

## Sizing

Each buy spends 33% of total holdings (BTC balance plus positions at latest
close). Three assets signalling together commit at most 99%. The bot tracks
its own ledger — balance, quantities, latest closes, and orders still waiting
to fill — because the harness sends no balance, and it never sizes a buy
above the BTC that is actually free after committed orders.

## Exits — whichever comes first

- **Trailing stop:** sell when the close falls 4% below the highest close
  since the position was opened.
- **Hard stop:** sell when the close falls 4% below the entry price.
- **Trend exit:** sell when the close falls under the 48-candle average
  (times 0.998).

A sell asks for 100%, which closes the whole position even if it has shrunk
under 20% of holdings. After a sell the asset is disarmed until its 6-candle
average falls back under its 48-candle average, so a stopped-out trade is not
bought straight back into the same move; the breakout rule itself also
requires a fresh 16-candle high before any re-entry.

## Mechanics respected

- Fills happen at the next candle's open, not the close the decision was made
  on, so the bot settles each waiting order at the next line's open before
  deciding, and expects slippage.
- Every trade costs 0.3%; the 1% breakout margin and the 4% stops are both
  wide of that.
- Decisions are deterministic functions of the candle lines seen so far: no
  randomness, no clock, no network, no files at runtime.

## Practice result

On the practice window (2026-12-01 → 2026-12-04, 288 steps) the bot made 5
filled trades, finished with 1.072205 BTC, worst drawdown 1.9476%, and a
score of 1.051322 BTC — above the 1.0 BTC a hold-only entry scores.
