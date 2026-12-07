// Public documentation context; never an execution or reward clearance.
import { readFileSync } from 'node:fs';
export const evidence = JSON.parse(readFileSync(new URL('./route-evidence.json', import.meta.url), 'utf8'));
export function routeFor(slug: string) {
  return evidence.routes[slug] ?? {
    status: 'research-only', sources: [], execution_authorized: false,
    checked_utc: null, historical_sync: 'unknown', eligibility: 'unverified',
    product: 'No protocol-specific route researched in this bounded pass.',
    minimum: 'unknown', exit: 'unknown', rewards: 'unknown',
    stop: 'Stop: no supported retail route, eligibility or incentive evidence. Generic ledger is an illustrative budget only.',
    next: 'Research official product and legal terms before considering any action.'
  };
}
// Overlay actions only: preserve every numeric field of the original scenario ledger.
export function evidenceActions(slug: string, steps: { action: string; wait_days: number; repeats: number }[]) {
  const r = evidence.routes[slug];
  if (!r) return;
  const actions = [
    `${r.status.toUpperCase()}: ${r.product} Evidence ${r.sources.join(', ')} checked ${r.checked_utc}; not verified for the Nov14 model date.`,
    `Research budget only, NOT a funding instruction. Original principal/withdrawal allowance retained for comparison; actual asset, chain and transaction costs require a new quote. ${r.minimum}`,
    `${r.next} No transaction, wallet connection, KYC form or signature is authorized.`,
    `Access check: ${r.eligibility}. ${r.stop}`,
    `Exit diligence: ${r.exit} Never equate a risk-change timelock with a guaranteed redemption time.`,
    `Holding assumption only: the ledger's elapsed days are not a product lock, incentive window or recommended exposure. ${r.stop}`,
    `Incentive diligence: ${r.rewards}. Source descriptions of yield or points are not an entitlement or a personal return estimate.`,
    `STOP before any execution: ${r.stop} ${r.conflicts}`,
    'Keep a read-only evidence record. Do not fund, deposit, borrow, stake, redeem or claim on the basis of this illustrative ledger.'
  ];
  steps.forEach((s, i) => {
    const original = s.action;
    if (s.wait_days > 0) s.action = actions[5]!;
    else if (s.repeats > 1) s.action = `Weekly read-only documentation review: ${r.exit} Incentives remain unknown; do not transact to manufacture activity.`;
    else if (original.startsWith('After reviewing')) s.action = actions[4]!;
    else if (original.startsWith('Only if a legitimate reward')) s.action = actions[6]!;
    else if (i === 0) s.action = actions[0]!;
    else if (i === 1) s.action = actions[1]!;
    else s.action = `${r.next} Access: ${r.eligibility}. No transaction or signature authorized.`;
  });
}
