// Fee assumptions used by plans.ts; these are scenarios, not live quotes.
import type { Proto } from './curve.ts';

export interface Fees { swap: number; lp: number; deposit: number; claim: number; bridge_in: number; note: string }

// Illustrative USDC costs per action; unspecified chains use FALLBACK_FEES.
export const FEES: Record<string, Fees> = {
  'Ethereum': { swap: 4.5, lp: 6.0, deposit: 3.0, claim: 4.0, bridge_in: 5.0, note: 'L1 gas $2-8 an action at 10-20 gwei' },
  'Base': { swap: 0.05, lp: 0.08, deposit: 0.04, claim: 0.05, bridge_in: 1.5, note: 'cents per action; Ethereum bridge $1-3' },
  'Arbitrum': { swap: 0.08, lp: 0.12, deposit: 0.06, claim: 0.08, bridge_in: 1.5, note: 'cents per action; canonical bridge $1-3, minutes' },
  'Binance': { swap: 0.15, lp: 0.25, deposit: 0.12, claim: 0.15, bridge_in: 0.5, note: '$0.10-0.30 an action' },
  'Solana': { swap: 0.01, lp: 0.02, deposit: 0.01, claim: 0.01, bridge_in: 0.1, note: 'fractions of a cent; rent ~$0.05' },
  'Monad': { swap: 0.02, lp: 0.03, deposit: 0.02, claim: 0.02, bridge_in: 0.5, note: 'fractions of a cent; Ethereum bridge under $1' },
  'Hyperliquid L1': { swap: 0.02, lp: 0.03, deposit: 0.02, claim: 0.02, bridge_in: 1.0, note: 'cents; perp deposit free, withdraws queue' },
  'Avalanche': { swap: 0.1, lp: 0.15, deposit: 0.08, claim: 0.1, bridge_in: 0.8, note: '$0.05-0.25 an action' },
  'Optimism': { swap: 0.05, lp: 0.08, deposit: 0.04, claim: 0.05, bridge_in: 1.0, note: 'cents; Ethereum bridge $1-3' },
  'Polygon': { swap: 0.01, lp: 0.02, deposit: 0.01, claim: 0.01, bridge_in: 0.3, note: 'fractions of a cent' },
  'Bitcoin': { swap: 2.0, lp: 2.5, deposit: 2.0, claim: 2.5, bridge_in: 5.0, note: '$1-10 a transfer; farming runs on a wrapped side' },
  'Sui': { swap: 0.02, lp: 0.03, deposit: 0.02, claim: 0.02, bridge_in: 0.8, note: 'fractions of a cent' },
  'Starknet': { swap: 0.05, lp: 0.08, deposit: 0.04, claim: 0.05, bridge_in: 1.5, note: 'cents; Ethereum bridge $1-4' },
  'Tron': { swap: 0.5, lp: 1.0, deposit: 0.5, claim: 0.5, bridge_in: 2.0, note: '5-30 TRX of energy per transfer' },
  'Mantle': { swap: 0.05, lp: 0.08, deposit: 0.04, claim: 0.05, bridge_in: 1.0, note: 'cents per action' },
  'Linea': { swap: 0.06, lp: 0.1, deposit: 0.05, claim: 0.06, bridge_in: 1.5, note: 'cents; Ethereum bridge $1-4' },
  'Berachain': { swap: 0.03, lp: 0.05, deposit: 0.03, claim: 0.03, bridge_in: 1.0, note: 'cents per action' },
  'Sonic': { swap: 0.02, lp: 0.03, deposit: 0.02, claim: 0.02, bridge_in: 0.8, note: 'fractions of a cent' },
};
const FALLBACK_FEES: Fees = { swap: 0.2, lp: 0.3, deposit: 0.15, claim: 0.2, bridge_in: 1.0, note: 'gas $0.05-0.50 an action here' };
export const feesFor = (chain: string | undefined): Fees =>
  chain !== undefined && FEES[chain] !== undefined ? FEES[chain]! : FALLBACK_FEES;

/** Position size by TVL tier, so plans read sized to the protocol. */
export const stakeFor = (p: Proto) => (p.tvl_usd >= 5e8 ? 200 : p.tvl_usd >= 5e7 ? 100 : 50);


