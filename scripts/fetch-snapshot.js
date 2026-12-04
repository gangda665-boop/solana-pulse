// Pulls the same CoinGecko endpoints the page uses in the browser and
// writes data/snapshot.json — the fallback the page shows if the live API
// is temporarily unreachable (e.g. public rate limit). Run with: node scripts/fetch-snapshot.js
// Uses curl (reliable through this machine's egress proxy) instead of
// Node's built-in https, whose TLS is flaky here.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const API = 'https://api.coingecko.com/api/v3';
const GT_API = 'https://api.geckoterminal.com/api/v2';
const UA = 'SolanaPulse/1.0 (hackathon demo; +https://github.com/gangda665-boop/longtail-analytics)';

function get(url) {
  const out = execSync(`curl -s -m 30 -A "${UA}" -H "Accept: application/json" "${url}"`, { maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out.toString('utf8'));
}

const markets = get(API + '/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h%2C7d');
const chart = get(API + '/coins/solana/market_chart?vs_currency=usd&days=7');
let pools = [];
try {
  const p = get(GT_API + '/networks/solana/trending_pools');
  pools = p.data || [];
} catch (e) { console.warn('Pools fetch failed, snapshot will have empty pools:', e.message); }
const out = { fetched_at: new Date().toISOString(), markets, chart, pools };
const dest = path.join(__dirname, '..', 'data', 'snapshot.json');
fs.writeFileSync(dest, JSON.stringify(out, null, 2));
console.log('Wrote', dest, '| tokens:', markets.length, '| pools:', pools.length, '| fetched_at:', out.fetched_at);
