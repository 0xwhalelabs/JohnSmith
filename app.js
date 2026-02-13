const state = {
  minBet: 10,
  maxBet: 500,
  dailyCap: 3000,
  cooldownMs: 3000,
  spentToday: 0,
  lastPlayAt: 0,
  nonce: 0,
  user: {
    id: 'u-neonwhale',
    handle: 'NeonWhale',
    balancePoints: 10000,
    stats: { plays: 0, wins: 0, avgR: 0, bestR: -Infinity, worstR: Infinity },
    history: []
  },
  selectedAsset: 'SOL',
  selectedPeriod: 7
};

const assets = ['SOL', 'AVAX', 'DOGE', 'MATIC', 'XRP', 'LINK'];
const marketData = {};

function genSeries(base) {
  const arr = [base];
  for (let i = 1; i < 450; i++) {
    const move = (Math.random() - 0.47) * 0.08;
    arr.push(Math.max(0.01, arr[i - 1] * (1 + move)));
  }
  return arr;
}
assets.forEach((asset, i) => (marketData[asset] = genSeries(10 + i * 7)));

const $ = (id) => document.getElementById(id);

function initAssets() {
  const grid = $('assetGrid');
  assets.forEach((asset) => {
    const btn = document.createElement('button');
    btn.textContent = asset;
    btn.className = `asset-card ${asset === state.selectedAsset ? 'active' : ''}`;
    btn.onclick = () => {
      state.selectedAsset = asset;
      [...grid.children].forEach((n) => n.classList.remove('active'));
      btn.classList.add('active');
    };
    grid.appendChild(btn);
  });
}

function bindTabs() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.tab-btn, .tab-content').forEach((el) => el.classList.remove('active'));
      btn.classList.add('active');
      $(btn.dataset.tab).classList.add('active');
      renderProfile();
    };
  });
}

function bindInputs() {
  $('betRange').oninput = (e) => ($('betAmount').value = e.target.value);
  $('betAmount').oninput = (e) => {
    const clean = Math.max(state.minBet, Math.min(state.maxBet, Number(e.target.value || state.minBet)));
    $('betRange').value = clean;
    e.target.value = clean;
  };
  $('periodSegment').querySelectorAll('button').forEach((btn) => {
    btn.onclick = () => {
      $('periodSegment').querySelectorAll('button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.selectedPeriod = Number(btn.dataset.period);
    };
  });
}

function pseudoRandom(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
  }
  return Math.abs(h >>> 0);
}

function pickWindow(asset, period, clientSeed) {
  const s = `${asset}:${period}:${clientSeed}:${state.nonce}`;
  const rand = pseudoRandom(s);
  const prices = marketData[asset];
  const maxStart = prices.length - period - 1;
  const start = rand % maxStart;
  const end = start + period;
  const r = (prices[end] - prices[start]) / prices[start];
  return { start, end, r, fairness: `clientSeed=${clientSeed || 'anon'} nonce=${state.nonce}` };
}

function fmtPct(v) { return `${(v * 100).toFixed(2)}%`; }

function roundDate(offset) {
  const d = new Date(Date.UTC(2024, 0, 1));
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

function recalcStats() {
  const hist = state.user.history;
  const plays = hist.length;
  const wins = hist.filter((h) => h.r > 0).length;
  const avgR = plays ? hist.reduce((a, c) => a + c.r, 0) / plays : 0;
  const rs = hist.map((h) => h.r);
  state.user.stats = {
    plays,
    wins,
    avgR,
    bestR: rs.length ? Math.max(...rs) : 0,
    worstR: rs.length ? Math.min(...rs) : 0
  };
}

function renderResult(play) {
  $('roundId').textContent = play.roundId;
  $('window').textContent = `${play.marketWindow.startDate} → ${play.marketWindow.endDate}`;
  $('returnR').textContent = fmtPct(play.returnR);
  $('delta').textContent = `${play.deltaPoints >= 0 ? '+' : ''}${play.deltaPoints.toFixed(2)} pts`;
  $('status').textContent = play.returnR >= 0 ? 'WIN' : 'LOSS';
  $('status').className = play.returnR >= 0 ? 'win' : 'loss';
  $('fairness').textContent = play.fairnessProof;
  $('resultCard').classList.remove('hidden');
}

function renderProfile() {
  recalcStats();
  $('balance').textContent = state.user.balancePoints.toFixed(2);
  $('plays').textContent = state.user.stats.plays;
  $('winRate').textContent = `${state.user.stats.plays ? ((state.user.stats.wins / state.user.stats.plays) * 100).toFixed(1) : 0}%`;
  $('avgR').textContent = fmtPct(state.user.stats.avgR);
  $('bestWorst').textContent = `${fmtPct(state.user.stats.bestR)} / ${fmtPct(state.user.stats.worstR)}`;

  const list = $('historyList');
  list.innerHTML = '';
  state.user.history.slice(0, 30).forEach((h) => {
    const li = document.createElement('li');
    li.textContent = `${h.time} | ${h.asset} ${h.period}D | ${fmtPct(h.r)} | ${h.delta >= 0 ? '+' : ''}${h.delta.toFixed(2)} pts`;
    list.appendChild(li);
  });
}

function renderLeaderboard() {
  const sample = [
    { handle: 'SolarCat', pnl: 320, winRate: 59.2, plays: 41 },
    { handle: 'NeonWhale', pnl: state.user.history.reduce((a, c) => a + c.delta, 0), winRate: Number(($('winRate').textContent || '0').replace('%', '')), plays: state.user.stats.plays },
    { handle: 'AvaxLancer', pnl: 144, winRate: 52.0, plays: 35 },
    { handle: 'DogePulse', pnl: 93, winRate: 48.1, plays: 67 }
  ].sort((a, b) => b.pnl - a.pnl);
  $('leaderTable').innerHTML = sample.map((r, idx) => `<tr ${r.handle === 'NeonWhale' ? 'style="background:#1f355f"' : ''}><td>${idx + 1}</td><td>${r.handle}</td><td>${r.pnl.toFixed(2)}</td><td>${r.winRate.toFixed(1)}%</td><td>${r.plays}</td></tr>`).join('');
}

function canPlay(bet) {
  const now = Date.now();
  if (now - state.lastPlayAt < state.cooldownMs) return 'Cooldown active (3s).';
  if (bet < state.minBet || bet > state.maxBet) return 'Bet out of range.';
  if (state.spentToday + bet > state.dailyCap) return 'Daily cap exceeded.';
  return null;
}

$('executeBtn').onclick = async () => {
  const bet = Number($('betAmount').value);
  const invalid = canPlay(bet);
  if (invalid) return $('betHint').textContent = invalid;

  $('betHint').textContent = '';
  $('animState').textContent = 'Glitching prism...';
  await new Promise((r) => setTimeout(r, 700));

  const seed = $('clientSeed').value.trim() || `guest-${Math.floor(Math.random() * 10000)}`;
  state.nonce += 1;
  const pick = pickWindow(state.selectedAsset, state.selectedPeriod, seed);
  const delta = bet * pick.r;
  state.user.balancePoints += delta;
  state.lastPlayAt = Date.now();
  state.spentToday += bet;

  const play = {
    roundId: `R-${Date.now().toString().slice(-6)}`,
    userId: state.user.id,
    asset: state.selectedAsset,
    period: state.selectedPeriod,
    bet,
    marketWindow: { startDate: roundDate(pick.start), endDate: roundDate(pick.end) },
    returnR: pick.r,
    deltaPoints: delta,
    delta,
    fairnessProof: pick.fairness,
    time: new Date().toISOString().slice(0, 19).replace('T', ' '),
    createdAt: new Date().toISOString()
  };

  state.user.history.unshift(play);
  $('animState').textContent = pick.r >= 0 ? 'WIN signal acquired' : 'LOSS trace detected';
  renderResult(play);
  renderProfile();
  renderLeaderboard();
};

$('leaderFilter').querySelectorAll('button').forEach((btn) => {
  btn.onclick = () => {
    $('leaderFilter').querySelectorAll('button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    renderLeaderboard();
  };
});

initAssets();
bindTabs();
bindInputs();
renderProfile();
renderLeaderboard();
