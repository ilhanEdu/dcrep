import { integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { servers } from './servers';
import {
  billingPeriodEnum,
  chainEnum,
  cryptoInvoiceStatusEnum,
  planEnum,
  snowflake,
  timestamps,
} from './_shared';

/**
 * A crypto payment invoice for a server plan. Funds go directly to the project
 * wallet; access is granted once the on-chain transfer is verified. Amounts are
 * USD-denominated (stablecoins ≈ 1:1); `expectedTokenAmount` is the token's
 * base-unit amount as a decimal string (BSC-USDT uses 18 decimals → exceeds JS
 * safe integers, hence text).
 */
export const cryptoInvoices = pgTable('crypto_invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  serverId: uuid('server_id')
    .notNull()
    .references(() => servers.id, { onDelete: 'cascade' }),
  plan: planEnum('plan').notNull(),
  period: billingPeriodEnum('period').notNull().default('monthly'),
  periodDays: integer('period_days').notNull(),
  chain: chainEnum('chain').notNull(),
  token: text('token').notNull(), // 'USDC' | 'USDT'
  toAddress: text('to_address').notNull(),
  /** Final price in USD cents after any promo discount. */
  amountUsdCents: integer('amount_usd_cents').notNull(),
  discountUsdCents: integer('discount_usd_cents').notNull().default(0),
  /** Expected on-chain transfer in token base units, as a decimal string. */
  expectedTokenAmount: text('expected_token_amount').notNull(),
  promoCodeId: uuid('promo_code_id'),
  status: cryptoInvoiceStatusEnum('status').notNull().default('pending'),
  txHash: text('tx_hash').unique(),
  /** On-chain sender of the verified transfer (for fraud review). */
  payerAddress: text('payer_address'),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdByDiscordId: snowflake('created_by_discord_id').notNull(),
  ...timestamps,
});

export type CryptoInvoice = typeof cryptoInvoices.$inferSelect;
export type NewCryptoInvoice = typeof cryptoInvoices.$inferInsert;
