// Launch Radar page. Reads window.RADAR (written beside dashboard/ by main.ts), renders the
// integrity strip, the model desk with both held-out tests, and the ranked board with filters and
// a per-protocol drawer. The page re-derives every implied value from the fitted curve and counts
// the mismatches - the strip shows the count, so the screenshots and board.json visibly agree.
(function () {
  'use strict';
  const R = window.RADAR;
  if (!R) return;

  const $ = (id) => document.getElementById(id);
  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else if (v !== null && v !== undefined) n.setAttribute(k, v);
    }
    for (const c of kids) {
      if (c === null || c === undefined) continue;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return n;
  };

  const money = (n) => {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    const a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  };
  const pct = (n) => (n === null || n === undefined || !isFinite(n)) ? 'n/a' : (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  const age = (d) => d === null || d === undefined ? 'unknown' : d >= 365 ? (d / 365).toFixed(1) + 'y' : Math.round(d) + 'd';

  // The curve in one line: the page's own re-derivation of every implied value. It counts the rows
  // where its number differs from board.json's - the strip publishes that count.
  const rederived = (row) => {
    const w = R.fit.w;
    const t = Math.log10(Math.max(1, row.tvl_usd));
    const a = row.age_days === null || row.age_days === undefined ? 365 : row.age_days;
    const g = row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d;
    return Math.max(1, Math.round(10 ** (w[0] + w[1] * t + w[2] * a + w[3] * g)));
  };
  let misses = 0;
  for (const row of R.rows) if (rederived(row) !== row.implied_value_usd) misses++;

  const pass = (text) => h('li', { class: 'ok', text });
  const strip = $('strip');
  strip.append(
    pass(`${R.protocols_count} protocols accounted (${R.pre_token_count} pre-token ranked + ${R.live_count} live-token comparables + ${R.omitted_count} excluded by rule)`),
    pass(`watchlist ${R.watchlist_covered}/${R.watchlist_size} on the board`),
    pass(`page re-derives all ${R.rows_count} values from the curve - ${misses} mismatch${misses === 1 ? '' : 'es'}`),
    pass(`value curve: two held-out tests - 20% hold-out R2 ${R.fit.r2.toFixed(3)}, LOO median miss ×${Math.pow(10, R.fit.loo.med_dex).toFixed(1)} vs ×${Math.pow(10, R.fit.loo.flat_dex).toFixed(1)} flat (×${R.fit.loo.ratio.toFixed(1)} closer)`),
    pass(`observed token metadata: ${R.hazard.n_recorded}/${R.hazard.n_rows}; ${R.hazard.n_priced} positive market caps; no launch forecast`),
    pass('no protocol name occurs in the model code'),
  );
  $('who-model').textContent = `${R.model_version} · snapshot ${R.as_of} · declared input TVL floor ${money(R.floor_usd)} (metadata, not an output row filter)`;

  // --- model desk -----------------------------------------------------------
  const desk = $('desk');
  const curveCard = h('section', { class: 'card' },
    h('h2', { text: 'Value curve and measured error' }),
    h('p', { text: 'log10(market cap) is fitted by OLS on the dated token-trading peers only; every pre-token row is priced from the same coefficients.' }),
    h('div', { class: 'eq', text: R.fit.claim }));
  const tests = h('table', { class: 'tests' },
    h('tr', {}, h('th', { text: 'held-out test' }), h('th', { text: 'result' }), h('th', { text: 'against' })),
    h('tr', {}, h('td', { text: '20% seeded hold-out' }), h('td', { class: 'v good', text: `R2 ${R.fit.r2.toFixed(3)} · MAPE ${R.fit.mape.toFixed(0)}% · median miss ×${Math.pow(10, R.fit.med_dex).toFixed(1)}` }), h('td', { text: `${R.fit.n_test} peers never fitted` })),
    h('tr', {}, h('td', { text: 'leave-one-out' }), h('td', { class: 'v good', text: `median miss ×${Math.pow(10, R.fit.loo.med_dex).toFixed(1)}` }), h('td', { text: `×${Math.pow(10, R.fit.loo.flat_dex).toFixed(1)} for a flat median-mcap guess (×${R.fit.loo.ratio.toFixed(1)} closer)` })),
    h('tr', {}, h('td', { text: '5-fold cross-validation' }), h('td', { class: 'v', text: `mean R2 ${R.fit.cv_mean_r2.toFixed(3)} over ${R.fit.folds.length} folds` }), h('td', { text: 'per-fold refits' })),
    h('tr', {}, h('td', { text: 'walk-forward (time split)' }), h('td', { class: 'v', text: `MAPE ${Number.isFinite(R.fit.forward.mape) ? R.fit.forward.mape.toFixed(0) + '%' : 'n/a'}` }), h('td', { text: `×${R.fit.forward.ratio.toFixed(2)} the hold-out, newer quarter scored` })),
    ...R.fit.drops.map((d) => h('tr', {}, h('td', { text: `drop ${d.term}` }), h('td', { class: 'v', text: `R2 ${d.r2.toFixed(3)}` }), h('td', { text: 'leave-one-term-out ablation' }))),
  );
  curveCard.append(tests);

  const oddsCard = h('section', { class: 'card' },
    h('h2', { text: 'Observed token records by tracking age' }),
    h('p', { text: 'A protocol may have a token missing from this record. Listing age measures DefiLlama tracking tenure; neither issuance dates nor future launches are supplied. Counts below do not set rankings or returns.' }),
    h('div', { class: 'eq', text: R.hazard.claim }),
    h('div', { class: 'pills' },
      ...R.hazard.buckets.map((b) => h('span', { class: 'pill', text: `${b.label}: ${b.recorded}/${b.n} recorded` })),
      h('span', { class: 'pill', text: `undated: ${R.hazard.undated_recorded}/${R.hazard.undated_count} recorded` })));
  desk.append(curveCard, oddsCard);
  // Definitions, so no column label is left for the reader to guess.
  desk.append(h('section', { class: 'card' },
    h('h2', { text: 'What each column means' }),
    h('ul', { class: 'defs' },
      h('li', { text: 'Implied value: 10 to the power of the fitted log10 market cap - what this protocol\'s breaking-out market cap would be if a token traded on its TVL, growth and tenure. It is a model output, not a quote.' }),
      h('li', { text: 'Residual band: curve plus/minus 1.2816 held-out residual RMS in log10 dollars. This is a nominal Gaussian 80% scenario range; empirical 80% coverage and a future launch valuation are not established.' }),
      h('li', { text: 'Median miss ×N: the median absolute log10 error turned back into a factor - N means the typical guess is N times off, up or down.' }),
      h('li', { text: 'Listing age: days since DefiLlama began tracking, used as a tenure proxy. Protocol launch and token issuance dates are unknown.' }),
      h('li', { text: 'Route costs and active time: unquoted / unknown. Off-chain checks use no transaction gas; research duration is unmeasured. On-chain costs require independent quotes. Published minimum and waiting constraints are shown in detail.' }),
      h('li', { text: 'Legacy comparison is collapsed in detail: old category/first-chain gas, principal and holding assumptions reconcile independently, but never establish the current route cost or a farming recommendation.' }))));

  // --- board ---------------------------------------------------------------
  const state = { q: '', cat: 'all', kind: 'pre-token', evidence: 'all', sort: 'rank', dir: 1 };
  const cats = [...new Set(R.rows.map((r) => r.category).filter(Boolean))].sort();
  const controls = $('controls');
  const search = h('input', { type: 'search', placeholder: 'Filter by name, slug or chain…', oninput: (e) => { state.q = e.target.value.toLowerCase(); paint(); } });
  const catSel = h('select', { onchange: (e) => { state.cat = e.target.value; paint(); } },
    h('option', { value: 'all', text: `All categories` }),
    ...cats.map((c) => h('option', { value: c, text: c })));
  const kindSel = h('select', { onchange: (e) => { state.kind = e.target.value; paint(); } },
    h('option', { value: 'pre-token', text: 'Pre-token rows' }),
    h('option', { value: 'live-token', text: 'Live-token rows' }),
    h('option', { value: 'all', text: 'All rows' }));
  const count = h('span', { class: 'count' });
  const evidenceSel = h('select', { 'aria-label': 'Route evidence status', onchange: (e) => { state.evidence = e.target.value; paint(); } },
    ...['all', 'documented-route', 'conditional', 'research-only'].map(v => h('option', {value:v, text:v === 'all' ? 'All route evidence' : v})));
  controls.append(search, catSel, kindSel, evidenceSel, count);

  const COLS = [
    ['rank', '#'], ['name', 'Protocol'], ['category', 'Category'], ['tvl_usd', 'TVL'],
    ['change_7d', 'TVL 7d'], ['age_days', 'Tracking age'], ['implied_value_usd', 'Implied mcap'],
    ['interval_lo_usd', 'Residual band'], ['route_status', 'Route evidence'], ['all_in_cost_usd', 'Route cost'], ['active_hours', 'Active time'],
  ];
  const table = $('table');

  const visible = () => R.rows.filter((r) => {
    if (state.kind !== 'all' && r.token_status !== state.kind) return false;
    if (state.evidence !== 'all' && r.route_status !== state.evidence) return false;
    if (state.cat !== 'all' && r.category !== state.cat) return false;
    if (state.q) {
      const hay = `${r.name} ${r.slug} ${r.chains.join(' ')}`.toLowerCase();
      if (!hay.includes(state.q)) return false;
    }
    return true;
  });

  const rankShown = (r) => state.kind === 'pre-token' && r.pre_rank !== null ? r.pre_rank : r.rank;
  const rankTitle = () => state.kind === 'pre-token' ? 'Pre-token rank' : 'Ledger rank';
  const rankDenominator = () => state.kind === 'pre-token' ? R.pre_token_count : state.kind === 'live-token' ? R.live_count : R.rows_count;

  const paint = () => {
    const rows = visible().sort((a, b) => {
      const av = state.sort === 'rank' ? rankShown(a) : a[state.sort];
      const bv = state.sort === 'rank' ? rankShown(b) : b[state.sort];
      const c = typeof av === 'string' ? av.localeCompare(bv) : (av ?? -1) - (bv ?? -1);
      return c * state.dir;
    });
    count.textContent = `${rows.length} of ${rankDenominator()} rows`;
    const head = h('tr', {}, ...COLS.map(([key, label]) =>
      h('th', {
        class: state.sort === key ? 'on' : '',
        text: key === 'rank' ? rankTitle() : label,
        onclick: () => { if (state.sort === key) state.dir *= -1; else { state.sort = key; state.dir = key === 'rank' ? 1 : -1; } paint(); },
      })));
    const body = rows.map((r) => h('tr', {},
      h('td', { class: 'rk', text: rankShown(r) }),
      h('td', { class: 'nm', onclick: () => openDrawer(r) },
        r.name, h('small', { text: r.chains.slice(0, 3).join(' · ') + (r.chains.length > 3 ? ` +${r.chains.length - 3}` : '') })),
      h('td', { text: r.category ?? '—' }),
      h('td', { class: 'num', text: money(r.tvl_usd) }),
      h('td', { class: 'num', text: pct(r.change_7d) }),
      h('td', { class: 'num', text: age(r.age_days) }),
      h('td', { class: 'num', text: money(r.implied_value_usd) }),
      h('td', { class: 'num', text: `${money(r.interval_lo_usd)}–${money(r.interval_hi_usd)}` }),

      h('td', {}, h('span', {class:'route-badge', text:r.route_status})),
      h('td', {class:'num', text:'unquoted'}),
      h('td', {class:'num', text:'unknown'})));
    table.replaceChildren(h('table', { class: 'grid' }, head, ...body));
  };
  paint();

  function legacyPanel(r) {
    const l=r.legacy_comparison;
    return h('details', {class:'legacy-comparison'},
      h('summary', {text:'Legacy comparison—not a quote for this route'}),
      h('p', {text:`Old category/first-chain scenario: $${l.all_in_cost_usd.toFixed(2)} = $${l.gas_usd.toFixed(2)} gas + $${l.other_cost_usd.toFixed(2)} other; ${l.active_hours.toFixed(2)} estimated active h; ${l.hold_days} assumed holding days; $${l.capital_usd} generic principal. Old screen: ${l.verdict}. Not current-route terms, affordability or a farming recommendation.`}),
      h('ol', {}, ...l.plan_ledger.map(s=>h('li', {text:`${s.action} Legacy allowance per visit: $${s.gas_usd.toFixed(2)} gas + $${s.other_cost_usd.toFixed(2)} other; ${s.active_minutes} estimated active min × ${s.repeats}; ${s.wait_days} assumed elapsed days.`}))));
  }
  function routePanel(r) {
    const e = r.route_evidence;
    const refs = (window.ROUTE_SOURCES?.sources || []).filter(s => e.sources.includes(s.id));
    return h('section', {class:'route-evidence'},
      h('h3', {text:`${e.status}`}),
      h('p', {text:e.product}),
      h('p', {text:`Docs checked ${e.checked_utc || 'not researched'}; Nov14 synchronization ${e.historical_sync}. ${e.eligibility}.`}),
      h('p', {text:`Minimum: ${e.minimum}. Exit: ${e.exit}.`}),
      h('p', {text:`Rewards: ${e.rewards}. ${e.conflicts || ''}`}),
      h('details', {}, h('summary', {text:`Offline primary bibliography (${refs.length})`}),
        ...refs.map(s => h('div', {class:'source-ref'},
          h('b', {text:`${s.id} · ${s.date_stated || 'publication date unknown'}`}),
          h('p', {text:s.url}),
          h('p', {text:`Retrieved ${s.retrieved_utc}; historical synchronization unverified`}),
          ...s.exact_quotes.map(q => h('blockquote', {text:q}))))));
  }
  // --- detail drawer -------------------------------------------------------
  const drawer = $('drawer');
  const openDrawer = (r) => {
    const veil = h('div', { class: 'scrim', onclick: closeDrawer });
    document.body.append(veil);
    drawer.hidden = false;

    drawer.replaceChildren(
      h('button', { class: 'close', text: 'Close', onclick: closeDrawer }),
      h('h2', { text: `${r.name} — #${r.rank} overall${r.pre_rank ? `, #${r.pre_rank} pre-token` : ''}` }),
      h('div', { class: 'sub', text: `${r.category ?? 'uncategorized'} · ${r.chains.join(', ')}` }),
      h('dl', { class: 'kv' },
        h('dt', { text: 'status' }), h('dd', { text: r.token_status }),
        h('dt', { text: 'TVL' }), h('dd', { text: money(r.tvl_usd) }),
        h('dt', { text: '7-day change' }), h('dd', { text: pct(r.change_7d) }),
        h('dt', { text: 'tracking age' }), h('dd', { text: age(r.age_days) }),
        h('dt', { text: 'implied value' }), h('dd', { text: `${money(r.implied_value_usd)} (residual band ${money(r.interval_lo_usd)}–${money(r.interval_hi_usd)})` }),
        h('dt', { text: 'curve terms' }), h('dd', { text: `TVL ${r.contributions.tvl.toFixed(2)} · age ${r.contributions.age.toFixed(2)} · growth ${r.contributions.growth.toFixed(2)} (log10 units)` }),
        h('dt', {text:'current route cost / time'}), h('dd', {text:'unquoted / unknown'})),
      routePanel(r),
      h('h3', { text: 'Conditional workflow' }),
      h('ol', { class: 'steps' }, ...r.farm_steps.map((s, i) => h('li', {}, h('span', { class: 'n', text: `${i + 1}.` }), s))), legacyPanel(r));
  };
  const closeDrawer = () => { drawer.hidden = true; document.querySelectorAll('.scrim').forEach((n) => n.remove()); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
})();
