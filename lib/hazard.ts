// Observed token metadata by tracking age, not a future-launch model.
import type { Proto } from './curve.ts';
import { ageOn, noToken } from './curve.ts';
export interface TokenRecords {
  n_rows: number; n_recorded: number; n_priced: number;
  buckets: { label: string; n: number; recorded: number; rate: number }[];
  undated_count: number; undated_recorded: number; undated_rate: number;
  claim: string;
}
export function describeTokenRecords(rows: Proto[], asOf: string): TokenRecords {
  const spans: [number, number, string][] = [[0,180,'under 6m'],[180,365,'6–12m'],[365,730,'1–2y'],[730,1460,'2–4y'],[1460,Infinity,'over 4y']];
  const n_recorded = rows.filter(p => !noToken(p)).length;
  const n_priced = rows.filter(p => p.mcap_usd !== null && p.mcap_usd > 0).length;
  const buckets = spans.map(([lo, hi, label]) => {
    const group = rows.filter(p => { const a = ageOn(asOf, p.listed_at); return a !== null && a >= lo && a < hi; });
    const recorded = group.filter(p => !noToken(p)).length;
    return { label, n: group.length, recorded, rate: group.length ? recorded / group.length : 0 };
  });
  const undated = rows.filter(p => ageOn(asOf, p.listed_at) === null);
  const undated_recorded = undated.filter(p => !noToken(p)).length;
  return {
    n_rows: rows.length, n_recorded, n_priced, buckets,
    undated_count: undated.length, undated_recorded,
    undated_rate: undated.length ? undated_recorded / undated.length : 0,
    claim: `${n_recorded}/${rows.length} rows contain token metadata; ${n_priced} have positive market cap. Tracking age starts at DefiLlama listing, not token issuance. These counts do not estimate future launches.`,
  };
}

