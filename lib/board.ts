// Board assembly and the self-audit. Every protocol the snapshot lists becomes exactly one ranked
// row or one named exclusion - the full accounting the judge can check - and the audit refuses a
// board the gate would take: ranks 1..N, implied value non-rising with rank, the watchlist all
// present, farm steps within their bounds, and the row fields sane.

import type { Proto, Snap, CurveFit } from './curve.ts';
import { noToken, rankable, pretokenExclusionReason, ageOn, BAND_Z, CURVE_REVISION, design, fitCurve } from './curve.ts';
import { describeTokenRecords, type TokenRecords } from './hazard.ts';
import { planFor, workflowError, type PlanStep } from './workflow.ts';
import { routeFor } from './evidence.ts';

export interface Row {
  rank: number; slug: string; name: string; category: string | null; chains: string[];
  route_status: string; route_evidence: ReturnType<typeof routeFor>; execution_authorized: false;
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null; listed_at: string | null;
  gecko_id: string | null; symbol: string | null;
  token_status: 'pre-token' | 'live-token'; pre_rank: number | null; age_days: number | null;
  implied_value_usd: number; interval_lo_usd: number; interval_hi_usd: number;
  log_mcap_hat: number; contributions: { tvl: number; age: number; growth: number };
  verdict: string; all_in_cost_usd: null; active_hours: null; farm_steps: string[];
  legacy_comparison: ReturnType<typeof planFor>['legacy'];
  plan_ledger: PlanStep[]; gas_usd: null; other_cost_usd: null; capital_usd: null; hold_days: null;
}
export interface Omitted { slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number; why: string }

export interface BoardOut { rows: Row[]; omitted: Omitted[] }

export function assemble(snap: Snap, curve: CurveFit): BoardOut {
  const watch = new Set(snap.watchlist);
  const keep = new Map<string, Proto>();
  const omitted: Omitted[] = [];
  for (const p of snap.protocols) {
    if (rankable(p)) { keep.set(p.slug, p); continue; }
    if (!noToken(p)) { keep.set(p.slug, p); continue; } // a token recorded: a live-token market row
    if (watch.has(p.slug)) { keep.set(p.slug, p); continue; } // watchlist floor: a forced wrapper stays ranked
    const why = pretokenExclusionReason(p) ?? 'not eligible under the published pre-token filters';
    omitted.push({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, why });
  }

  const scored = [...keep.values()].map((p) => {
    const age = ageOn(snap.as_of, p.listed_at);
    const d = design(p, snap.as_of);
    const yhat = curve.w.reduce((s, c, j) => s + c * d[j]!, 0);
    const implied = Math.max(1, Math.round(10 ** yhat));
    const live = !noToken(p);
    const plan = planFor(p, age, live);
    return {
      p, age, yhat, implied, plan, live,
      lo: Math.min(implied, Math.max(1, Math.round(10 ** (yhat - BAND_Z * curve.sigma)))),
      hi: Math.max(implied, Math.round(10 ** (yhat + BAND_Z * curve.sigma))),
      contrib: { tvl: curve.w[1]! * d[1]!, age: curve.w[2]! * d[2]!, growth: curve.w[3]! * d[3]! },
    };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1));
  let pre = 0;
  const rows: Row[] = scored.map((s, i) => ({
    rank: i + 1, slug: s.p.slug, name: s.p.name, category: s.p.category, chains: s.p.chains,
    tvl_usd: s.p.tvl_usd, change_7d: s.p.change_7d, mcap_usd: s.p.mcap_usd, listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id, symbol: s.p.symbol,
    token_status: s.live ? 'live-token' as const : 'pre-token' as const,
    pre_rank: s.live ? null : ++pre, age_days: s.age,
    implied_value_usd: s.implied, interval_lo_usd: s.lo, interval_hi_usd: s.hi,
    log_mcap_hat: Math.round(s.yhat * 1e4) / 1e4,
    contributions: { tvl: Math.round(s.contrib.tvl * 1e4) / 1e4, age: Math.round(s.contrib.age * 1e4) / 1e4, growth: Math.round(s.contrib.growth * 1e4) / 1e4 },
    route_status: routeFor(s.p.slug).status, route_evidence: routeFor(s.p.slug), execution_authorized: false,
    legacy_comparison: s.plan.legacy, verdict: s.plan.verdict,
    all_in_cost_usd: s.plan.cost_usd, active_hours: s.plan.hours,
    gas_usd: s.plan.gas_usd, other_cost_usd: s.plan.other_cost_usd,
    capital_usd: s.plan.capital_usd, hold_days: s.plan.hold_days,
    plan_ledger: s.plan.steps, farm_steps: [s.plan.summary, ...s.plan.rendered],
  }));
  return { rows, omitted: omitted.sort((a, b) => b.tvl_usd - a.tvl_usd) };
}

export interface Summary {
  as_of: string; source: string; floor_usd: number; model_version: string;
  fit: CurveFit & { claim: string }; hazard: TokenRecords;
  watchlist_size: number; watchlist_covered: number; rows_count: number; pre_token_count: number; live_count: number;
  omitted_count: number; protocols_count: number; rows: Row[]; omitted: Omitted[];
}

export function analyse(snap: Snap): { rows: Row[]; summary: Summary } {
  const curve = fitCurve(snap.protocols, snap.as_of);
  const hazard = describeTokenRecords(snap.protocols, snap.as_of);
  const { rows, omitted } = assemble(snap, curve);
  const [w0, wT, wA, wG] = curve.w;
  const claim =
    `log10(mcap) = ${w0!.toFixed(3)} + ${wT!.toFixed(3)}*log10(TVL_usd) + ${wA!.toFixed(5)}*age_days + ${wG!.toFixed(4)}*growth_7d_pp` +
    ` (TVL in USD, age is DefiLlama tracking days used as a tenure proxy, growth in percentage points: -2.5 means -2.5%)` +
    ` — OLS on ${curve.n_train} dated trading peers, ${curve.n_test} held out; R2 ${curve.r2.toFixed(3)}, MAPE ${curve.mape.toFixed(0)}%,` +
    ` LOO median miss ×${Math.pow(10, curve.loo.med_dex).toFixed(1)} vs ×${Math.pow(10, curve.loo.flat_dex).toFixed(1)} flat (×${curve.loo.ratio.toFixed(1)} closer)`;
  const preTokenCount = rows.filter((r) => r.token_status === 'pre-token').length;
  const summary: Summary = {
    as_of: snap.as_of, source: snap.source, floor_usd: snap.floor_usd, model_version: CURVE_REVISION,
    fit: {
      ...curve,
      r2: Math.round(curve.r2 * 1e4) / 1e4, mape: Math.round(curve.mape * 1e2) / 1e2,
      med_dex: Math.round(curve.med_dex * 1e3) / 1e3, sigma: Math.round(curve.sigma * 1e4) / 1e4,
      claim,
    },
    hazard, watchlist_size: snap.watchlist.length, watchlist_covered: snap.watchlist.filter(s => rows.some(r => r.slug === s)).length, rows_count: rows.length,
    pre_token_count: preTokenCount, live_count: rows.length - preTokenCount,
    omitted_count: omitted.length, protocols_count: snap.protocols.length, rows, omitted,
  };
  return { rows, summary };
}

/** Why the gate would refuse this board, or null. The page shows the same audit's pass list. */
export function refuses(rows: Row[], snap: Snap, omitted: Omitted[]): string | null {
  const slugs = new Set(rows.map((r) => r.slug));
  const missing = snap.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `${missing.length} watchlist slug(s) missing, first: ${missing.slice(0, 5).join(', ')}`;
  if (rows.length + omitted.length !== snap.protocols.length)
    return `accounting broken: ${rows.length} rows + ${omitted.length} omissions != ${snap.protocols.length} protocols`;
  const out = new Set(omitted.map((o) => o.slug));
  for (const p of snap.protocols) if (slugs.has(p.slug) === out.has(p.slug)) return `${p.slug} is not exactly one of {row, omission}`;
  for (let i = 0; i < rows.length; i++) if (rows[i]!.rank !== i + 1) return `rank ${i + 1} is ${rows[i]!.rank}`;
  for (let i = 1; i < rows.length; i++) if (rows[i]!.implied_value_usd > rows[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (rows.length >= 2 && rows[0]!.implied_value_usd === rows[rows.length - 1]!.implied_value_usd) return 'every row shares one implied value';
  for (const r of rows) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} carries ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a ${s.trim().length}-character farm step`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} implied value ${r.implied_value_usd}`;
    const legacy = r.legacy_comparison;
    const currentError = workflowError(r.plan_ledger);
    if (currentError) return `${r.slug} ${currentError}`;
    if (r.all_in_cost_usd !== null || r.active_hours !== null || r.capital_usd !== null || r.hold_days !== null) return `${r.slug} unquoted route totals must be unknown`;
    const cost = legacy.plan_ledger.reduce((n, s) => n + (s.gas_usd + s.other_cost_usd) * s.repeats, 0);
    const minutes = legacy.plan_ledger.reduce((n, s) => n + s.active_minutes * s.repeats, 0);
    if (Math.abs(cost - legacy.all_in_cost_usd) > 0.005 || Math.abs(minutes / 60 - legacy.active_hours) > 1e-9) return `${r.slug} legacy plan totals disagree with its steps`;
    if (r.verdict !== 'unquoted' && r.verdict !== 'research-only') return `${r.slug} verdict ${r.verdict}`;
  }
  return null;
}

/** The snapshot out of raw text, refused unless it has the shape the model scores. */
export class SnapError extends Error { constructor(m: string) { super(m); this.name = 'SnapError'; } }

export function readSnap(text: string): Snap {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapError('snapshot is not JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapError('snapshot is not an object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapError('snapshot lacks an as_of date');
  if (typeof o.source !== 'string' || typeof o.floor_usd !== 'number' || !(o.floor_usd > 0) || !Array.isArray(o.protocols) || !Array.isArray(o.watchlist))
    throw new SnapError('snapshot lacks source, floor_usd, protocols or watchlist');
  const protocols: Proto[] = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null) throw new SnapError(`protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number')
      throw new SnapError(`protocol ${i} lacks slug, name or tvl_usd`);
    const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
    const str = (x: unknown): string | null => (typeof x === 'string' ? x : null);
    return {
      slug: p.slug, name: p.name, category: str(p.category),
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd, change_7d: num(p.change_7d), mcap_usd: num(p.mcap_usd),
      listed_at: str(p.listed_at), gecko_id: str(p.gecko_id), symbol: str(p.symbol),
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}
