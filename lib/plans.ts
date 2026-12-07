// A scenario ledger: rendered steps and totals share exactly the same objects.
// The sealed snapshot contains no incentive terms, current fees or product routes.
import type { Proto } from './curve.ts';
import { feesFor, stakeFor } from './farms.ts';
import { evidenceActions } from './evidence.ts';

export interface PlanStep {
  action: string;
  gas_usd: number;
  other_cost_usd: number;
  active_minutes: number;
  repeats: number;
  wait_days: number;
}
export interface Plan {
  steps: PlanStep[];
  rendered: string[];
  gas_usd: number;
  other_cost_usd: number;
  cost_usd: number;
  hours: number;
  hold_days: number;
  capital_usd: number;
  verdict: 'farm' | 'thin' | 'skip';
  summary: string;
}
const cents = (n: number) => Math.round(n * 100) / 100;
const dollars = (n: number) => '$' + n.toFixed(2);
export function planFor(p: Proto, age: number | null, live: boolean): Plan {
  const fee = feesFor(p.chains[0]);
  const chain = p.chains[0] ?? 'an unverified chain';
  const capital = stakeFor(p);
  const hold = live ? 30 : age === null ? 45 : age < 180 ? 90 : age < 365 ? 60 : age < 730 ? 45 : 30;
  const visits = Math.ceil(hold / 7);
  const category = (p.category ?? '').toLowerCase();
  const steps: PlanStep[] = [];
  const add = (action: string, gas = 0, other = 0, minutes = 5, repeats = 1, wait = 0) =>
    steps.push({ action, gas_usd: cents(gas), other_cost_usd: cents(other), active_minutes: minutes, repeats, wait_days: wait });
  add(`Verify ${p.name}'s official interface, supported assets, minimum ticket and current incentive terms. This snapshot establishes none of them; stop if the route cannot be confirmed.`, 0, 0, 10);
  add(`Funding scenario: allocate ${dollars(capital)} principal on ${chain} and a separate gas reserve. Budget a $4 exchange withdrawal; existing funded wallets can avoid that charge. Principal is capital at risk, not a fee.`, 0, 4, 30);
  const rwa = /rwa|treasury|tokenized|credit|private/.test(category);
  if (rwa) {
    add(`Check jurisdiction, accreditation and minimum subscription for ${p.name}. Eligibility is unknown; do not submit identity or send funds merely because this scenario lists the protocol.`, 0, 0, 15);
    add(`Only if eligible and the ticket fits ${dollars(capital)}, subscribe through the verified route. Settlement timing must be checked; the snapshot supplies no settlement or redemption promise.`, fee.deposit, 0, 10);
  } else if (/dex|yield|farm|liquidity/.test(category)) {
    add(`If a suitable pool exists, swap half of ${dollars(capital)} on ${p.name}. Illustrative spread/slippage allowance is 0.2% of principal; actual pool depth and trading fees must be quoted first.`, fee.swap, capital * 0.002, 3);
    add(`Add both assets to that pool on ${chain}; verify the token addresses, pool contract and withdrawal path. Impermanent loss and contract loss are excluded from the fee estimate.`, fee.lp, 0, 5);
  } else if (/lend|cdp|collateral|mintage|stability/.test(category)) {
    add(`If supported, supply ${dollars(capital)} to ${p.name} on ${chain}. Start with supply only; borrowing is excluded because collateral limits, interest and incentives are absent from the snapshot.`, fee.deposit, 0, 5);
  } else if (/stak|restak|liquid/.test(category)) {
    add(`If the verified product supports it, stake ${dollars(capital)} through ${p.name}. Check receipt liquidity, validator risk and the actual exit queue; no yield rate or queue length is known here.`, fee.deposit, 0, 5);
  } else if (/bridge/.test(category)) {
    add(`Verify a supported route through ${p.name}; bridge ${dollars(capital)} only after quoting source and destination fees. Scenario service-fee allowance is 0.1% of principal.`, fee.bridge_in, capital * 0.001, 15);
    add(`On arrival, verify receipt of the exact destination asset and the return route before further use. No additional swap or farming contract is assumed.`, 0, 0, 5);
  } else if (/perp|deriv|basis|options/.test(category)) {
    add(`Verify whether ${p.name} offers an eligible non-leveraged deposit route. This scenario includes the deposit only; trading PnL, funding and leverage are excluded and may dominate any incentive.`, fee.deposit, 0, 10);
  } else {
    add(`Confirm ${p.name}'s real supported core action before acting. This generic scenario budgets one deposit of ${dollars(capital)} on ${chain}; it is conditional, not proof a retail deposit exists.`, fee.deposit, 0, 10);
  }
  add(`Weekly review of ${p.name}: check position value, approvals, changed terms and official announcements. This is an off-chain check; do not generate transactions simply to inflate activity.`, 0, 0, 5, visits);
  add(`Illustrative holding period: ${hold} days. This is a planning assumption based on tracking age, not a published snapshot window, launch date or qualification rule; ${dollars(capital)} remains exposed.`, 0, 0, 0, 1, hold);
  const exitGas = /dex|yield|farm|liquidity/.test(category) ? fee.lp
    : /bridge/.test(category) ? fee.bridge_in : fee.deposit + fee.claim;
  add(`After reviewing terms, redeem or withdraw through ${p.name}'s verified exit route. Actual queues, liquidity and redemption costs must be checked before the initial deposit.`, exitGas, 0, 10);
  add(`Only if a legitimate reward is available, inspect and claim through the official interface. Claim eligibility and launch are unknown; this conservative budget includes one possible claim transaction.`, fee.claim, 0, 10);
  evidenceActions(p.slug, steps);
  const gas = cents(steps.reduce((n, s) => n + s.gas_usd * s.repeats, 0));
  const other = cents(steps.reduce((n, s) => n + s.other_cost_usd * s.repeats, 0));
  const cost = cents(gas + other);
  const hours = steps.reduce((n, s) => n + s.active_minutes * s.repeats, 0) / 60;
  const verdict = rwa ? 'skip' : cost <= 12 && hours <= 3 ? 'farm' : cost <= 45 && hours <= 5 ? 'thin' : 'skip';
  const summary = `Budget screen ONLY: ${verdict}; not route verification or a farm recommendation. Scenario total ${dollars(cost)} = ${dollars(gas)} gas + ${dollars(other)} other charges; ${hours.toFixed(2)} active hours, ${hold} holding days and ${dollars(capital)} principal at risk. Fees are assumptions; returns, eligibility and future launch are unknown.`;
  const rendered = steps.map(s => `${s.action} Budget per visit: ${dollars(s.gas_usd)} gas + ${dollars(s.other_cost_usd)} other; ${s.active_minutes} active min; ${s.repeats} visit(s)${s.wait_days ? '; ' + s.wait_days + ' elapsed days' : ''}.`);
  return { steps, rendered, gas_usd: gas, other_cost_usd: other, cost_usd: cost, hours, hold_days: hold, capital_usd: capital, verdict, summary };
}
