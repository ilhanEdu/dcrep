/**
 * Crypto billing — config, pricing, and on-chain payment verification.
 *
 * Payments settle directly to the project wallet (non-custodial). A buyer pays a
 * USD-denominated amount in a stablecoin, then submits the tx hash; we verify
 * the ERC-20/BEP-20 Transfer on-chain via a public RPC (no API key) and grant
 * access. Stablecoins are treated as 1:1 with USD.
 */

import { PLAN_LIMITS } from '@dcrep/shared';
import type { Plan } from '@dcrep/shared';

/**
 * Payout destination. Required — there is deliberately no fallback.
 *
 * This used to default to a hardcoded address committed to the repo, so a
 * deployment that forgot the env var would silently invoice customers and
 * direct their funds to whatever address happened to be in source control. For
 * an irreversible on-chain transfer that is the worst possible default, so a
 * missing/malformed value now fails the request loudly instead.
 *
 * Resolved lazily rather than at module load: `next build` imports this module
 * while prerendering, and a build machine has no reason to hold the wallet.
 */
const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

export function payoutWallet(): string {
  const raw = (process.env.CRYPTO_PAYOUT_WALLET ?? '').trim();
  if (!raw) {
    throw new Error(
      'CRYPTO_PAYOUT_WALLET is not set — refusing to issue an invoice with no verified payout address.',
    );
  }
  if (!EVM_ADDRESS_RE.test(raw)) {
    throw new Error(
      `CRYPTO_PAYOUT_WALLET is not a valid EVM address (${raw.slice(0, 10)}…) — refusing to issue an invoice.`,
    );
  }
  return raw;
}

/** True when a payout address is configured — used to hide checkout entirely. */
export function payoutWalletConfigured(): boolean {
  try {
    payoutWallet();
    return true;
  } catch {
    return false;
  }
}

/**
 * How long after an invoice's expiry a payment can still be verified. Someone
 * who sends funds at minute 59 of the 1-hour TTL must be able to submit the tx
 * hash afterwards. Invoices inside this grace window are also still "amount-
 * reserving" — their exact amounts can't be re-issued to new invoices.
 */
export const VERIFY_GRACE_MS = 24 * 60 * 60 * 1000;

export type ChainKey = 'ethereum' | 'bsc';
export type BillingPeriod = 'monthly' | 'annual';

export interface ChainConfig {
  key: ChainKey;
  chainId: number;
  label: string;
  token: 'USDC' | 'USDT';
  tokenAddress: string;
  decimals: number;
  rpcUrl: string;
  explorerTx: string;
  minConfirmations: number;
}

export const CHAINS: Record<ChainKey, ChainConfig> = {
  ethereum: {
    key: 'ethereum',
    chainId: 1,
    label: 'Ethereum',
    token: 'USDC',
    tokenAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    decimals: 6,
    rpcUrl: 'https://ethereum-rpc.publicnode.com',
    explorerTx: 'https://etherscan.io/tx/',
    minConfirmations: 3,
  },
  bsc: {
    key: 'bsc',
    chainId: 56,
    label: 'BNB Smart Chain',
    token: 'USDT',
    tokenAddress: '0x55d398326f99059fF775485246999027B3197955',
    decimals: 18,
    rpcUrl: 'https://bsc-rpc.publicnode.com',
    explorerTx: 'https://bscscan.com/tx/',
    minConfirmations: 6,
  },
};

export const PERIOD_DAYS: Record<BillingPeriod, number> = { monthly: 30, annual: 365 };
/** Annual = 10× monthly (two months free). */
const ANNUAL_MONTHS = 10;

export type PaidPlan = Exclude<Plan, 'free'>;

/** Base price in USD cents for a plan + period (before promos). */
export function priceCents(plan: PaidPlan, period: BillingPeriod): number {
  const monthly = PLAN_LIMITS[plan]?.priceMonthlyUsd ?? 0;
  const usd = period === 'annual' ? monthly * ANNUAL_MONTHS : monthly;
  return usd * 100;
}

/** Convert USD cents → token base-unit amount (decimal string). 1 USD = 1 token. */
export function toTokenBaseUnits(usdCents: number, decimals: number): string {
  // amount = usdCents * 10^(decimals-2)
  const factor = 10n ** BigInt(decimals - 2);
  return (BigInt(usdCents) * factor).toString();
}

/**
 * A tiny "tag" added to the price so each invoice has a unique, exact amount —
 * `tag` (1..9999) maps to ≤ ~0.01 token and stays within 6 displayed decimals.
 * Exact-amount matching is what makes a random/borrowed transfer unusable.
 */
export function uniqueTagBaseUnits(decimals: number, tag: number): bigint {
  const scale = 10n ** BigInt(Math.max(0, decimals - 6));
  return BigInt(tag) * scale;
}

export function randomTag(): number {
  return 1 + Math.floor(Math.random() * 9999);
}

/** Human display for a token base-unit amount (decimal string). */
export function formatTokenAmount(baseUnits: string, decimals: number): string {
  const v = BigInt(baseUnits);
  const d = BigInt(10) ** BigInt(decimals);
  const whole = v / d;
  const frac = v % d;
  if (frac === 0n) return whole.toString();
  const fracStr = frac.toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${whole}.${fracStr}`;
}

// ─── On-chain verification ───────────────────────────────────

const TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

interface RpcLog {
  address: string;
  topics: string[];
  data: string;
}
interface RpcReceipt {
  status: string;
  blockNumber: string;
  logs: RpcLog[];
}

async function rpc<T>(url: string, method: string, params: unknown[]): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`RPC ${method} HTTP ${res.status}`);
  const json = (await res.json()) as { result?: T; error?: { message: string } };
  if (json.error) throw new Error(`RPC ${method}: ${json.error.message}`);
  return json.result as T;
}

function addrFromTopic(topic: string): string {
  return '0x' + topic.slice(-40).toLowerCase();
}

export interface VerifyResult {
  ok: boolean;
  error?: string;
  confirmations?: number;
  paidAmount?: string;
  /** Token sender (the payer's address). */
  from?: string;
  /** Block timestamp (unix seconds) the transfer was mined in. */
  blockTimestamp?: number;
}

/**
 * Verify a stablecoin transfer: the tx succeeded, contains a Transfer of the
 * expected token to our wallet for at least `expectedAmount` base units, and has
 * enough confirmations.
 */
export async function verifyTransfer(
  chain: ChainConfig,
  txHash: string,
  toAddress: string,
  expectedAmount: string,
): Promise<VerifyResult> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return { ok: false, error: 'Invalid transaction hash.' };

  let receipt: RpcReceipt | null;
  try {
    receipt = await rpc<RpcReceipt | null>(chain.rpcUrl, 'eth_getTransactionReceipt', [txHash]);
  } catch (e) {
    return { ok: false, error: `Could not reach ${chain.label}: ${(e as Error).message}` };
  }
  if (!receipt) return { ok: false, error: 'Transaction not found yet. Wait a moment and retry.' };
  if (receipt.status !== '0x1') return { ok: false, error: 'Transaction failed on-chain.' };

  const want = BigInt(expectedAmount);
  const token = chain.tokenAddress.toLowerCase();
  const to = toAddress.toLowerCase();

  let matched: bigint | null = null;
  let from: string | undefined;
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== token) continue;
    if ((log.topics[0] ?? '').toLowerCase() !== TRANSFER_TOPIC) continue;
    if (log.topics.length < 3) continue;
    if (addrFromTopic(log.topics[2]!) !== to) continue;
    const amount = BigInt(log.data === '0x' ? '0x0' : log.data);
    // Exact match: each invoice has a unique amount, so this binds the tx to
    // this invoice and makes an arbitrary/borrowed transfer unusable.
    if (amount === want) {
      matched = amount;
      from = addrFromTopic(log.topics[1]!);
      break;
    }
  }
  if (matched === null) {
    return {
      ok: false,
      error: `No ${chain.token} transfer of the exact invoice amount to the payment address was found in this transaction. Send the exact amount shown.`,
    };
  }

  let confirmations = 0;
  try {
    const head = BigInt(await rpc<string>(chain.rpcUrl, 'eth_blockNumber', []));
    confirmations = Number(head - BigInt(receipt.blockNumber));
  } catch {
    confirmations = 0;
  }
  if (confirmations < chain.minConfirmations) {
    return {
      ok: false,
      error: `Payment seen, awaiting confirmations (${Math.max(confirmations, 0)}/${chain.minConfirmations}). Retry shortly.`,
      confirmations,
    };
  }

  // Block timestamp — used to reject transactions that predate the invoice
  // (a borrowed/forwarded historical hash).
  let blockTimestamp: number | undefined;
  try {
    const block = await rpc<{ timestamp: string } | null>(chain.rpcUrl, 'eth_getBlockByNumber', [
      receipt.blockNumber,
      false,
    ]);
    if (block?.timestamp) blockTimestamp = Number(BigInt(block.timestamp));
  } catch {
    blockTimestamp = undefined;
  }

  return { ok: true, confirmations, paidAmount: matched.toString(), from, blockTimestamp };
}
