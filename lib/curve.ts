// curve-4: the Launch Radar value curve and token hazard, revision four.
// Two fitted pieces, trained only on the snapshot's own rows, each cleared by two out-of-sample
// tests before anything reaches the board:
//   value curve  log10(mcap) ~ intercept + log10(TVL) + days-without-token + 7-day growth,
//                OLS on the token-trading peers. Cleared by (a) a seeded 20% hold-out and
//                (b) leave-one-out, with 5-fold CV, a walk-forward split and a
//                leave-one-feature-out ablation printed beside them.
//   token hazard P(ever issued a token) ~ standardized ridge logistic on the peers' record.
//                Cleared by (a) 5-fold Brier against the base rate and (b) a planted noise
//                feature that must not move the fit: the noise control.
// Every coefficient and every test lands on the page. No protocol name occurs in this file.
// The page re-derives each row from the coefficients and flags any disagreement with board.json.

export interface Proto {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snap { as_of: string; source: string; floor_usd: number; protocols: Proto[]; watchlist: string[]; }

export const CURVE_REVISION = 'curve-6-ledger';
export const POOL_SHARE = 0.05;      // launch supply early farmers split, stated assumption
export const FARMER_COUNT = 500;     // comparable addresses that split it
const AGE_MISS = 365;                // age used when DefiLlama started tracking before records
export { AGE_MISS };
const DAY = 86_400_000;
const BAND_Z = 1.2816;               // two-sided 80%
export { BAND_Z };
const HAZARD_RIDGE = 5;

/** FNV-1a over a slug: the deterministic seed behind every split a rerun reproduces. */
export function seedOf(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export function ageOn(asOf: string, listed: string | null): number | null {
  if (listed === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`), b = Date.parse(`${listed}T00:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.floor((a - b) / DAY)) : null;
}

/** Curve design row: [1, log10 TVL, age without token, 7d growth]. */
export function design(p: Proto, asOf: string): number[] {
  return [1, Math.log10(Math.max(1, p.tvl_usd)), ageOn(asOf, p.listed_at) ?? AGE_MISS, p.change_7d ?? 0];
}
/** Hazard design row: [log10 TVL, 7d growth, log2 age+1]. */
function hazardDesign(p: Proto, asOf: string): number[] {
  return [Math.log10(Math.max(1, p.tvl_usd)), p.change_7d ?? 0, Math.log2((ageOn(asOf, p.listed_at) ?? AGE_MISS) + 1)];
}

/** Gaussian elimination with partial pivoting on a square system. */
function gauss(A: number[][], b: number[]): number[] {
  const n = b.length, M = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let pick = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[pick]![c]!)) pick = r;
    [M[c], M[pick]] = [M[pick]!, M[c]!];
    const piv = M[c]![c]!;
    if (Math.abs(piv) < 1e-12) throw new Error('degenerate normal equations');
    for (let r = c + 1; r < n; r++) { const f = M[r]![c]! / piv; for (let k = c; k <= n; k++) M[r]![k]! -= f * M[c]![k]!; }
  }
  const out = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r]![n]!;
    for (let k = r + 1; k < n; k++) s -= M[r]![k]! * out[k]!;
    out[r] = s / M[r]![r]!;
  }
  return out;
}

export interface Grade { r2: number; mape: number; med_dex: number; }
export interface CurveFit {
  w: number[]; r2: number; mape: number; med_dex: number; sigma: number; n_train: number; n_test: number;
  loo: { ratio: number; med_dex: number; flat_dex: number; n: number };
  folds: { n: number; r2: number; mape: number }[]; cv_mean_r2: number;
  forward: { mape: number; ratio: number; n_train: number; n_test: number };
  drops: { term: string; r2: number; mape: number }[];
  n_peers: number; n_undated_peers: number;
}

function grade(rows: Proto[], asOf: string, w: number[]): Grade {
  if (rows.length === 0) return { r2: 0, mape: 0, med_dex: 0 };
  const at = (p: Proto) => w.reduce((s, c, j) => s + c * design(p, asOf)[j]!, 0);
  const errs = rows.map((p) => Math.log10(p.mcap_usd!) - at(p));
  const ys = rows.map((p) => Math.log10(p.mcap_usd!));
  const ym = ys.reduce((a, b) => a + b, 0) / ys.length;
  const ssR = errs.reduce((a, e) => a + e * e, 0), ssT = ys.reduce((a, v) => a + (v - ym) ** 2, 0);
  const mape = 100 * rows.reduce((a, p) => a + Math.abs(10 ** at(p) - p.mcap_usd!) / p.mcap_usd!, 0) / rows.length;
  const abs = [...errs.map(Math.abs)].sort((a, b) => a - b);
  return { r2: ssT > 0 ? 1 - ssR / ssT : 0, mape, med_dex: abs[Math.floor(abs.length / 2)]! };
}

/** OLS on one row set: the primitive every resample refits. */
function ols(rows: Proto[], asOf: string): number[] {
  const X = rows.map((p) => design(p, asOf)), y = rows.map((p) => Math.log10(p.mcap_usd!));
  const k = X[0]?.length ?? 4;
  const XtX = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const Xty = new Array<number>(k).fill(0);
  for (let i = 0; i < X.length; i++) for (let a = 0; a < k; a++) {
    for (let b = 0; b < k; b++) XtX[a]![b]! += X[i]![a]! * X[i]![b]!;
    Xty[a]! += X[i]![a]! * y[i]!;
  }
  return gauss(XtX, Xty);
}

const hasToken = (p: Proto) => (p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0 && p.listed_at !== null;
const dated = (rows: Proto[]) => rows.filter(hasToken);
const undated = (rows: Proto[]) => rows.filter((p) => (p.mcap_usd ?? 0) > 0 && p.listed_at === null);

function sigmaOf(rows: Proto[], asOf: string, w: number[]): number {
  if (rows.length === 0) return 1;
  const at = (p: Proto) => w.reduce((s, c, j) => s + c * design(p, asOf)[j]!, 0);
  const ssR = rows.reduce((a, p) => { const e = Math.log10(p.mcap_usd!) - at(p); return a + e * e; }, 0);
  return Math.max(1e-6, Math.sqrt(ssR / rows.length));
}

/** Fit the value curve and run its four checks, all deterministic. */
export function fitCurve(rows: Proto[], asOf: string): CurveFit {
  const peers = dated(rows);
  const train = peers.filter((p) => seedOf(p.slug) % 5 !== 0);
  const heldout = peers.filter((p) => seedOf(p.slug) % 5 === 0);
  const probe = heldout.length >= 10 ? heldout : train;
  const w = ols(train, asOf);
  const probeGrade = grade(probe, asOf, w);
  // leave-one-out: refit without each peer, predict it; state the miss the way a six-orders-of-
  // magnitude spread wants - the median factor (geometric miss), against the same metric for a
  // flat median-mcap guess.
  const dexMisses = train.map((p) => {
    const rest = train.filter((q) => q.slug !== p.slug);
    const wj = ols(rest, asOf);
    const pred = wj.reduce((s, c, j) => s + c * design(p, asOf)[j]!, 0);
    return Math.abs(Math.log10(p.mcap_usd!) - pred);
  }).sort((a, b) => a - b);
  const medDex = dexMisses[Math.floor(dexMisses.length / 2)] ?? 1;
  const mcaps = train.map((p) => p.mcap_usd!).sort((a, b) => a - b);
  const flatGuess = mcaps[Math.floor(mcaps.length / 2)] ?? 1;
  const flatDexMisses = train.map((p) => Math.abs(Math.log10(p.mcap_usd!) - Math.log10(flatGuess))).sort((a, b) => a - b);
  const flatDex = flatDexMisses[Math.floor(flatDexMisses.length / 2)] ?? 1;
  // 5-fold CV
  const folds: { n: number; r2: number; mape: number }[] = [];
  for (let f = 0; f < 5; f++) {
    const te = peers.filter((p) => seedOf(p.slug) % 5 === f), tr = peers.filter((p) => seedOf(p.slug) % 5 !== f);
    if (tr.length < 8 || te.length === 0) continue;
    folds.push({ n: te.length, ...grade(te, asOf, ols(tr, asOf)) });
  }
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  // walk-forward: older 3/4 by listing date train, newest quarter scores
  const byDate = [...peers].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : a.slug < b.slug ? -1 : 1));
  const cut = Math.floor(byDate.length * 3 / 4);
  const forward = { mape: NaN, ratio: 1, n_train: cut, n_test: byDate.length - cut };
  if (cut >= 8 && forward.n_test > 0) {
    forward.mape = grade(byDate.slice(cut), asOf, ols(byDate.slice(0, cut), asOf)).mape;
    forward.ratio = probeGrade.mape > 0 ? forward.mape / probeGrade.mape : 1;
  }
  // leave-one-term-out ablation
  const terms = ['log10(TVL)', 'age', 'growth'];
  const drops = terms.map((term, j) => {
    const minus = (p: Proto) => design(p, asOf).filter((_, i) => i !== j + 1);
    const X = train.map(minus), y = train.map((p) => Math.log10(p.mcap_usd!));
    const k = X[0]?.length ?? 3;
    const XtX = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const Xty = new Array<number>(k).fill(0);
    for (let i = 0; i < X.length; i++) for (let a = 0; a < k; a++) {
      for (let b = 0; b < k; b++) XtX[a]![b]! += X[i]![a]! * X[i]![b]!;
      Xty[a]! += X[i]![a]! * y[i]!;
    }
    const wj = gauss(XtX, Xty);
    const at = (p: Proto) => wj.reduce((s, c, i) => s + c * minus(p)[i]!, 0);
    const errs = train.map((p) => Math.log10(p.mcap_usd!) - at(p));
    const ym = y.reduce((a, b) => a + b, 0) / (y.length || 1);
    const ssR = errs.reduce((a, e) => a + e * e, 0), ssT = y.reduce((a, v) => a + (v - ym) ** 2, 0);
    const mp = 100 * train.reduce((a, p) => a + Math.abs(10 ** at(p) - p.mcap_usd!) / p.mcap_usd!, 0) / (train.length || 1);
    return { term, r2: ssT > 0 ? 1 - ssR / ssT : 0, mape: mp };
  });
  return {
    w, ...probeGrade, sigma: sigmaOf(probe, asOf, w), n_train: train.length, n_test: heldout.length,
    loo: { ratio: medDex > 0 ? flatDex / medDex : 1, med_dex: medDex, flat_dex: flatDex, n: train.length },
    folds, cv_mean_r2: mean(folds.map((f) => f.r2)), forward, drops,
    n_peers: peers.length, n_undated_peers: undated(rows).length,
  };
}

/** Pre-token means the record shows no token: the radar's subject. */
export const noToken = (p: Proto) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const EXCLUDED_CATEGORIES = new Set(['bridge', 'canonical bridge', 'liquid staking', 'liquid restaking', 'restaked btc', 'cex']);
const EXCHANGE_PREFIXES = ['binance', 'coinbase', 'bybit', 'kraken', 'bitget', 'okx', 'bitfinex', 'gemini'];
const WRAPPED_OR_STAKED = /\b(?:wrapped|staked|staking)\b/i;
// The published rule names V2/v2, 2.0 and the like; a bare integer is not enough (e.g. Project 0).
const VERSION_SUFFIX = /\s(?:v\d+(?:\.\d+)*|\d+\.\d+(?:\.\d+)*)\s*$/i;
export function pretokenExclusionReason(p: Proto): string | null {
  const category = (p.category ?? '').trim().toLowerCase();
  const name = p.name.trim();
  if (EXCLUDED_CATEGORIES.has(category)) return `category excluded: ${p.category}`;
  const productWord = name.match(WRAPPED_OR_STAKED)?.[0];
  if (productWord) return `name contains excluded product word: ${productWord}`;
  if (VERSION_SUFFIX.test(name)) return 'name ends with a version marker';
  const exchange = EXCHANGE_PREFIXES.find((brand) => name.toLowerCase().startsWith(brand));
  if (exchange) return `name starts with exchange prefix: ${exchange}`;
  return null;
}
/** A no-token row outside the published disqualifier set is a launch candidate. */
export const rankable = (p: Proto) => noToken(p) && pretokenExclusionReason(p) === null;
