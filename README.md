# Solana Pulse — Solana Ecosystem Analytics

A live analytics dashboard for the Solana ecosystem: prices, market cap, volume, trends and trending on-chain pools in one view. Built for the **CoinGecko × Superteam “Long Tail” hackathon — Analytics, Data & Media track** (December 2026).

![Dashboard overview](screenshots/dashboard-top.png)
![Token table](screenshots/token-table.png)
![Trending Solana pools](screenshots/pools.png)

## What it does

- **Ecosystem overview cards** — total market cap and 24h volume of the top 100 Solana-ecosystem tokens, SOL price, top 24h gainer and loser.
- **SOL 7-day price chart** and a **top-10 tokens by market cap** bar chart (plain canvas, no chart library).
- **Searchable, sortable token table** — top 100 Solana-ecosystem tokens by market cap, with price, 24h / 7d change, market cap, 24h volume and 7-day sparklines. Filters: hide stablecoins, gainers-only, losers-only.
- **Trending Solana pools (on-chain)** — the hottest pools on the Solana network right now, with price, 24h volume, liquidity, FDV and creation date.
- **Refresh button** reloads live data; if the public API is temporarily unreachable the page falls back to the most recent cached snapshot and says so clearly in a banner — nothing is invented or estimated.

## How to run

No build step, no backend, no API key. Just serve the folder (any static server works) and open it:

```bash
python3 -m http.server 8000
# open http://localhost:8000/
```

Or open `index.html` directly in a browser (note: `fetch()` of the local `data/snapshot.json` fallback needs `http(s)://`, so the served version is recommended).

To refresh the cached fallback snapshot (same endpoints the page uses live):

```bash
node scripts/fetch-snapshot.js
```

## How CoinGecko API is used

All data comes from the **CoinGecko public API** — no key required, no account, no paid plan:

| Endpoint | Used for |
|---|---|
| `GET /coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&sparkline=true&price_change_percentage=24h,7d` | Token table, overview cards, top-10 market-cap chart |
| `GET /coins/solana/market_chart?vs_currency=usd&days=7` | SOL 7-day price chart |
| `GET /networks/solana/trending_pools` (GeckoTerminal — CoinGecko on-chain API) | Trending Solana pools section |

The page fetches these endpoints directly from the browser (CoinGecko sends `Access-Control-Allow-Origin: *`). All data displays are labelled **“Data by CoinGecko”** / **“Powered by CoinGecko API”**, as required by the CoinGecko API terms. The fallback snapshot in `data/snapshot.json` is a pull of the same three endpoints, timestamped (`fetched_at`), and the page shows its timestamp whenever it is used.

## How Solana is used

Solana Pulse is Solana-native end to end:

- The entire dataset is the **Solana ecosystem** — every token is a Solana-ecosystem asset as classified by CoinGecko's `solana-ecosystem` category, and SOL itself is the featured asset (dedicated price chart, overview card).
- The on-chain section reads **Solana network** pool data from CoinGecko's on-chain (GeckoTerminal) API — real Solana DEX pools, their prices, volumes, liquidity and FDV.
- No trading, no wallet connection, no real funds: the dashboard is read-only analytics.

## Project structure

```
.
├── index.html            # dashboard markup
├── styles.css            # dark theme
├── app.js                # data fetching, rendering, canvas charts (no dependencies)
├── data/
│   └── snapshot.json     # cached API pull, used only if live fetch fails
├── scripts/
│   ├── fetch-snapshot.js # refresh data/snapshot.json (curl-based)
│   └── screenshot.py     # headless-Chromium screenshots for this README
├── screenshots/          # dashboard screenshots
├── .env.example          # no variables needed (file exists per checklist)
└── LICENSE               # MIT
```

## Data attribution

Market and on-chain data: **Data by CoinGecko** — [Powered by CoinGecko API](https://www.coingecko.com/en/api). Pool data via GeckoTerminal (CoinGecko on-chain API). Solana Pulse is not affiliated with CoinGecko, Solana Labs or Superteam.

## Hackathon

- Event: CoinGecko × Superteam “Long Tail” hackathon — Analytics, Data & Media track
- Built: December 2026 (project created during the hackathon build window, Dec 1–15, 2026)
- License: MIT (see `LICENSE`)
