# Token Radar

A token launch radar: reads a sealed protocol snapshot (758 protocols, >= $5M TVL) and ranks 200 launches by *implied value* — what a token would be worth today if it launched now — with a concrete farm plan for each.

Built for [make.fun token-radar-01](https://make.fun/bounty/token-radar-01) with the [Gemini CLI](https://github.com/google-gemini/gemini-cli) harness (model `gemini-3-flash-preview`), recorded in sealed sessions.

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/duskcompile/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/duskcompile/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

## What it does

- `main.ts` (Node 22+, stdlib only) reads `/input/snapshot.json` and writes `/output/board.json` plus `dossier.json`.
- Every watchlist slug is covered; at least 60 rows come from outside the watchlist; ranks 1..N appear exactly once.
- Value model: `implied_value = f(TVL, 7d growth, age)` with noise-damped growth, a capped launch premium, and separate curves for token-trading protocols vs pre-token protocols.
- Farm plans are category-specific: 3-12 concrete steps, each with cost and time, generated from the protocol's actual metrics — no hardcoded project names.
- `dashboard/` is a static, network-free page: sortable, filterable, with a per-protocol detail view.

## Run

```bash
node --version   # >= 22.18
npm run build    # or: npx tsx main.ts  (kit starter uses its own runner)
```

Input: `/input/snapshot.json` (sealed). Output: `/output/board.json`, `/output/dossier.json`, `dashboard/`, `screenshots/`.

## License

MIT — see LICENSE.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
