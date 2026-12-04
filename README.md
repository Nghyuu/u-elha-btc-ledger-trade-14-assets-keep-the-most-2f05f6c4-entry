# u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4-entry

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Nghyuu/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4-entry/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Nghyuu/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4-entry/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Breakout Ledger — a deterministic trading bot for make.fun's BTC Ledger bounty. It trades ETH, SOL and RAY against BTC on 15-minute candles: it buys when an asset's BTC-quoted close breaks above its previous 16-candle high by more than 1%, sized at 33% of total holdings per asset, and exits on a 4% trailing stop, a 4% stop below entry, or a close under the 48-candle average. Practice window score: 1.051322 BTC (final 1.072205 BTC, worst drawdown 1.9476%, 5 filled trades). See STRATEGY.md for the full rules.

## Run it

```sh
node main.ts
```

The bot reads BTC-quoted candle lines on stdin (one JSON object per line: `{"asset":"ETH","t":<ms>,"open":"…","high":"…","low":"…","close":"…","volume":"0"}`) and writes exactly one decision per line on stdout (`{"action":"hold"}`, `{"action":"buy","pct":N}` or `{"action":"sell","pct":N}`). It needs Node 22.18 or later and nothing else to install.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
