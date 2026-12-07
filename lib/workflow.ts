// Current workflow costs are not inherited scenario prices.
import {readFileSync} from 'node:fs';
import type {Proto} from './curve.ts';
import {planFor as oldPlan} from './legacy-plans.ts';
import {routeFor} from './evidence.ts';
export interface PlanStep {kind:string;action:string;gas_usd:number|null;other_cost_usd:number|null;active_minutes:number|null;wait:string}
export const workflows:Record<string,PlanStep[]>=JSON.parse(readFileSync(new URL('./workflows.json',import.meta.url),'utf8'));
export function planFor(p:Proto,age:number|null,live:boolean){
 const old=oldPlan(p,age,live),r=routeFor(p.slug);
 const legacy={label:'LEGACY comparison—not a quote for this route',verdict:old.verdict,all_in_cost_usd:old.cost_usd,gas_usd:old.gas_usd,other_cost_usd:old.other_cost_usd,active_hours:old.hours,hold_days:old.hold_days,capital_usd:old.capital_usd,plan_ledger:old.steps};
 const fallback=['Unverified route: identify primary product documentation and its actual asset, chain and operator before selecting a workflow.','Research minimums, legal eligibility, current fees and withdrawal constraints; this bounded pass established no usable protocol-specific route.','Obtain a documented operation sequence and independent transaction quotes before considering use; no farming recommendation or reward entitlement is established.'];
 const steps=workflows[p.slug]??fallback.map(action=>({kind:'offchain',action,gas_usd:0,other_cost_usd:0,active_minutes:null,wait:'unknown'}));
 const rendered=steps.map(s=>`${s.action} ${s.kind==='offchain'?'Off-chain check: no transaction gas; research time unmeasured.':'On-chain costs: unquoted; active time unknown.'} Waiting constraint: ${s.wait}.`);
 return {steps,rendered,legacy,verdict:r.status==='research-only'?'research-only':'unquoted',gas_usd:null,other_cost_usd:null,cost_usd:null,hours:null,hold_days:null,capital_usd:null,
 summary:`Current route: ${r.status}. Full-route cost, active time and capital in USD are UNKNOWN, not zero. Minimum: ${r.minimum}. Sources: ${r.sources.join(', ')||'none'}.`};
}
export function workflowError(steps:PlanStep[]):string|null{
 for(const s of steps){
 if(s.kind==='offchain'&&(s.gas_usd!==0||s.other_cost_usd!==0))return 'offchain research carries transaction charges';
 if(s.kind==='onchain'&&(s.gas_usd!==null||s.other_cost_usd!==null))return 'unquoted onchain cost must remain unknown';
 if(s.active_minutes!==null)return 'unmeasured active time must remain unknown';
 }return null;
}
