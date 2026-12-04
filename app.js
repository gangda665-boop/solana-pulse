/* Solana Pulse — Solana ecosystem analytics dashboard.
 * All data comes from the CoinGecko public API (no key required):
 *   - /coins/markets (Solana ecosystem, top 100 by market cap)
 *   - /coins/solana/market_chart (SOL 7-day price history)
 *   - GeckoTerminal on-chain API: /networks/solana/trending_pools
 * If the live API is unreachable, the page falls back to data/snapshot.json
 * (a build-time pull from the same endpoints) and says so clearly.
 */

const API = 'https://api.coingecko.com/api/v3';
const GT_API = 'https://api.geckoterminal.com/api/v2';
const STABLE_SYMBOLS = new Set(['usdt', 'usdc', 'dai', 'usde', 'usds', 'fdusd', 'pyusd', 'tusd', 'usdd', 'usdx', 'usd1']);

let tokens = [];
let solChart = null;

const $ = (id) => document.getElementById(id);
const fmtUSD = (n, digits = 2) =>
  n == null || isNaN(n) ? '—' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const fmtCompact = (n) => {
  if (n == null || isNaN(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
  if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  if (abs >= 1e3) return '$' + (n / 1e3).toFixed(2) + 'K';
  return fmtUSD(n);
};
const fmtPct = (n) => (n == null || isNaN(n) ? '—' : (n >= 0 ? '+' : '') + n.toFixed(2) + '%');
const pctClass = (n) => (n == null || isNaN(n) ? '' : n >= 0 ? 'pos' : 'neg');
const fmtTime = (iso) => new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

async function fetchJSON(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' from ' + url);
  return res.json();
}

function setStatus(mode, text) {
  const el = $('data-status');
  el.className = 'status-pill ' + mode;
  el.textContent = text;
}

/* ---------- charts (plain canvas, no dependencies) ---------- */

function drawLineChart(canvas, points, opts = {}) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, pad = { l: 64, r: 14, t: 14, b: 26 };
  ctx.clearRect(0, 0, W, H);
  if (!points || points.length < 2) { ctx.fillStyle = '#93a0c2'; ctx.font = '14px sans-serif'; ctx.fillText('No chart data', 20, 40); return; }
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  let minY = Math.min(...ys), maxY = Math.max(...ys);
  if (maxY === minY) { maxY += 1; minY -= 1; }
  const px = x => pad.l + ((x - minX) / (maxX - minX)) * (W - pad.l - pad.r);
  const py = y => pad.t + (1 - (y - minY) / (maxY - minY)) * (H - pad.t - pad.b);
  // grid + y labels
  ctx.strokeStyle = '#263154'; ctx.fillStyle = '#93a0c2'; ctx.font = '11px sans-serif'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const v = minY + (maxY - minY) * (i / 4), y = py(v);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
    ctx.fillText('$' + v.toFixed(2), 8, y + 4);
  }
  // area + line
  const grad = ctx.createLinearGradient(0, pad.t, 0, H - pad.b);
  grad.addColorStop(0, 'rgba(20,241,149,0.35)'); grad.addColorStop(1, 'rgba(20,241,149,0)');
  ctx.beginPath();
  points.forEach((p, i) => { i ? ctx.lineTo(px(p[0]), py(p[1])) : ctx.moveTo(px(p[0]), py(p[1])); });
  ctx.strokeStyle = '#14f195'; ctx.lineWidth = 2; ctx.stroke();
  ctx.lineTo(px(points[points.length - 1][0]), H - pad.b); ctx.lineTo(px(points[0][0]), H - pad.b); ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();
  // x labels (first / last date)
  ctx.fillStyle = '#93a0c2';
  ctx.fillText(new Date(minX).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), pad.l, H - 8);
  const lastLabel = new Date(maxX).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  ctx.fillText(lastLabel, W - pad.r - ctx.measureText(lastLabel).width, H - 8);
}

function drawBarChart(canvas, items) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, pad = { l: 90, r: 16, t: 14, b: 30 };
  ctx.clearRect(0, 0, W, H);
  if (!items.length) return;
  const max = Math.max(...items.map(i => i.value));
  const rowH = (H - pad.t - pad.b) / items.length;
  ctx.font = '12px sans-serif';
  items.forEach((item, i) => {
    const y = pad.t + i * rowH + rowH * 0.18, h = rowH * 0.64;
    const w = ((item.value / max) * (W - pad.l - pad.r - 90));
    ctx.fillStyle = '#93a0c2';
    ctx.fillText(item.label.slice(0, 14), 8, y + h / 2 + 4);
    const grad = ctx.createLinearGradient(pad.l, 0, pad.l + w, 0);
    grad.addColorStop(0, '#9945ff'); grad.addColorStop(1, '#14f195');
    ctx.fillStyle = grad;
    ctx.fillRect(pad.l, y, Math.max(w, 2), h);
    ctx.fillStyle = '#e8ecf7';
    ctx.fillText(fmtCompact(item.value), pad.l + w + 8, y + h / 2 + 4);
  });
}

function drawSparkline(canvas, prices) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  if (!prices || prices.length < 2) return;
  const min = Math.min(...prices), max = Math.max(...prices);
  const range = max - min || 1;
  const up = prices[prices.length - 1] >= prices[0];
  ctx.beginPath();
  prices.forEach((p, i) => {
    const x = (i / (prices.length - 1)) * (W - 2) + 1;
    const y = 2 + (1 - (p - min) / range) * (H - 4);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.strokeStyle = up ? '#14f195' : '#ff5c7a'; ctx.lineWidth = 1.5; ctx.stroke();
}

/* ---------- rendering ---------- */

function renderOverview(list) {
  const mcap = list.reduce((s, t) => s + (t.market_cap || 0), 0);
  const vol = list.reduce((s, t) => s + (t.total_volume || 0), 0);
  const sol = list.find(t => t.id === 'solana');
  const sorted24 = [...list].filter(t => t.price_change_percentage_24h != null);
  const gainer = sorted24.reduce((a, b) => (b.price_change_percentage_24h > a.price_change_percentage_24h ? b : a), sorted24[0]);
  const loser = sorted24.reduce((a, b) => (b.price_change_percentage_24h < a.price_change_percentage_24h ? b : a), sorted24[0]);

  $('stat-mcap').textContent = fmtCompact(mcap);
  $('stat-volume').textContent = fmtCompact(vol);
  $('stat-count').textContent = list.length;
  if (sol) {
    $('stat-sol').textContent = fmtUSD(sol.current_price);
    const el = $('stat-sol-sub');
    el.textContent = fmtPct(sol.price_change_percentage_24h) + ' (24h)';
    el.className = 'card-sub ' + pctClass(sol.price_change_percentage_24h);
  }
  if (gainer) {
    $('stat-gainer').textContent = gainer.symbol.toUpperCase();
    const el = $('stat-gainer-sub');
    el.textContent = gainer.name + ' · ' + fmtPct(gainer.price_change_percentage_24h);
    el.className = 'card-sub pos';
  }
  if (loser) {
    $('stat-loser').textContent = loser.symbol.toUpperCase();
    const el = $('stat-loser-sub');
    el.textContent = loser.name + ' · ' + fmtPct(loser.price_change_percentage_24h);
    el.className = 'card-sub neg';
  }
}

function currentFilter() {
  const q = $('search').value.trim().toLowerCase();
  const hideStable = $('hide-stable').checked;
  const gainersOnly = $('gainers-only').checked;
  const losersOnly = $('losers-only').checked;
  return tokens.filter(t => {
    if (q && !(t.name.toLowerCase().includes(q) || t.symbol.toLowerCase().includes(q))) return false;
    if (hideStable && STABLE_SYMBOLS.has(t.symbol.toLowerCase())) return false;
    if (gainersOnly && !(t.price_change_percentage_24h > 0)) return false;
    if (losersOnly && !(t.price_change_percentage_24h < 0)) return false;
    return true;
  });
}

function sortList(list) {
  const key = $('sort').value;
  const by = {
    market_cap_desc: (a, b) => (b.market_cap || 0) - (a.market_cap || 0),
    market_cap_asc: (a, b) => (a.market_cap || 0) - (b.market_cap || 0),
    price_desc: (a, b) => (b.current_price || 0) - (a.current_price || 0),
    change24_desc: (a, b) => (b.price_change_percentage_24h || 0) - (a.price_change_percentage_24h || 0),
    change24_asc: (a, b) => (a.price_change_percentage_24h || 0) - (b.price_change_percentage_24h || 0),
    volume_desc: (a, b) => (b.total_volume || 0) - (a.total_volume || 0),
  }[key] || ((a, b) => 0);
  return [...list].sort(by);
}

function renderTable() {
  const rows = sortList(currentFilter());
  const tbody = $('token-rows');
  tbody.innerHTML = '';
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="loading-cell">No tokens match the current filters.</td></tr>';
  }
  rows.forEach((t, i) => {
    const tr = document.createElement('tr');
    const priceDigits = t.current_price < 0.01 ? 6 : t.current_price < 1 ? 4 : 2;
    tr.innerHTML =
      '<td>' + (i + 1) + '</td>' +
      '<td><span class="token-cell"><img src="' + t.image + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' +
      t.name + ' <small>' + t.symbol + '</small></span></td>' +
      '<td>' + fmtUSD(t.current_price, priceDigits) + '</td>' +
      '<td class="' + pctClass(t.price_change_percentage_24h) + '">' + fmtPct(t.price_change_percentage_24h) + '</td>' +
      '<td class="' + pctClass(t.price_change_percentage_7d_in_currency) + '">' + fmtPct(t.price_change_percentage_7d_in_currency) + '</td>' +
      '<td>' + fmtCompact(t.market_cap) + '</td>' +
      '<td>' + fmtCompact(t.total_volume) + '</td>' +
      '<td><canvas class="spark" width="120" height="32"></canvas></td>';
    tbody.appendChild(tr);
    drawSparkline(tr.querySelector('canvas'), t.sparkline_in_7d && t.sparkline_in_7d.price);
  });
  $('table-count').textContent = 'Showing ' + rows.length + ' of ' + tokens.length + ' tokens';
}

function renderPools(pools) {
  const tbody = $('pool-rows');
  tbody.innerHTML = '';
  if (!pools.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="loading-cell">No pool data available right now.</td></tr>';
    return;
  }
  pools.slice(0, 10).forEach((p, i) => {
    const a = p.attributes;
    const tr = document.createElement('tr');
    tr.innerHTML =
      '<td>' + (i + 1) + '</td>' +
      '<td><strong>' + a.name + '</strong></td>' +
      '<td>$' + Number(a.base_token_price_usd).toFixed(6) + '</td>' +
      '<td>' + fmtCompact(Number(a.volume_usd && a.volume_usd.h24)) + '</td>' +
      '<td>' + fmtCompact(Number(a.reserve_in_usd)) + '</td>' +
      '<td>' + fmtCompact(Number(a.fdv_usd)) + '</td>' +
      '<td>' + new Date(a.pool_created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + '</td>';
    tbody.appendChild(tr);
  });
}

/* ---------- data loading ---------- */

async function loadLive() {
  const marketsUrl = API + '/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h%2C7d';
  const [markets, chart, pools] = await Promise.all([
    fetchJSON(marketsUrl),
    fetchJSON(API + '/coins/solana/market_chart?vs_currency=usd&days=7'),
    fetchJSON(GT_API + '/networks/solana/trending_pools').catch(() => ({ data: [] })),
  ]);
  return { markets, chart, pools: pools.data || [], fetchedAt: new Date().toISOString(), source: 'live' };
}

async function loadSnapshot() {
  const snap = await fetchJSON('data/snapshot.json');
  return { markets: snap.markets, chart: snap.chart, pools: snap.pools || [], fetchedAt: snap.fetched_at, source: 'snapshot' };
}

async function loadAll() {
  setStatus('', 'Connecting…');
  $('error-banner').hidden = true;
  $('snapshot-banner').hidden = true;
  try {
    const data = await loadLive();
    applyData(data);
    setStatus('live', '● Live — Data by CoinGecko');
  } catch (e) {
    console.warn('Live API failed, trying snapshot:', e);
    try {
      const data = await loadSnapshot();
      applyData(data);
      $('snapshot-banner').hidden = false;
      $('snapshot-time').textContent = fmtTime(data.fetchedAt);
      setStatus('cached', '● Cached snapshot — Data by CoinGecko');
    } catch (e2) {
      setStatus('error', '● Data unavailable');
      const b = $('error-banner');
      b.hidden = false;
      b.textContent = 'Could not load data from the CoinGecko API right now (rate limit or network). Please try again in a minute.';
    }
  }
}

function applyData(data) {
  tokens = data.markets || [];
  solChart = data.chart || null;
  renderOverview(tokens);
  renderTable();
  renderPools(data.pools || []);
  if (solChart && solChart.prices) {
    drawLineChart($('sol-chart'), solChart.prices);
    const first = solChart.prices[0][1], last = solChart.prices[solChart.prices.length - 1][1];
    const chg = ((last - first) / first) * 100;
    $('sol-chart-caption').textContent =
      'SOL ' + fmtUSD(first) + ' → ' + fmtUSD(last) + ' over 7 days (' + fmtPct(chg) + ') · Data by CoinGecko';
  }
  const top10 = [...tokens].sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0)).slice(0, 10)
    .map(t => ({ label: t.symbol.toUpperCase(), value: t.market_cap || 0 }));
  drawBarChart($('mcap-chart'), top10);
  $('updated-line').textContent = 'Last updated: ' + fmtTime(data.fetchedAt) +
    (data.source === 'snapshot' ? ' (cached snapshot — Data by CoinGecko)' : ' · Data by CoinGecko');
}

['search', 'sort', 'hide-stable', 'gainers-only', 'losers-only'].forEach(id => {
  $(id).addEventListener('input', renderTable);
  $(id).addEventListener('change', renderTable);
});
$('refresh-btn').addEventListener('click', loadAll);

loadAll();
