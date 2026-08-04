/**
 * Integration tests for the money path.
 *
 * These cover the failure modes the audit found, and each one fails against the
 * pre-fix code:
 *  - settlement was three sequential statements, so a mid-way failure consumed
 *    the customer's payment and granted nothing;
 *  - the promo cap was checked at invoice creation and incremented at
 *    settlement, so concurrent checkouts all passed a one-use code;
 *  - two live invoices could share an exact amount, making a single on-chain
 *    transfer ambiguous between them.
 */

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  closeTestDb,
  hasTestDb,
  makeServer,
  resetTestDb,
  snowflake,
  testDb,
} from './helpers/testdb';
import { cryptoInvoices, promoCodes, subscriptions } from '../schema/index';
import {
  claimPromoRedemption,
  createCryptoInvoice,
  findUnreconciledPayments,
  markInvoicePaid,
  releasePromoRedemption,
  settleCryptoInvoice,
} from '../queries/platform';
import { getSubscription } from '../queries/web';

const HOUR = 60 * 60 * 1000;

describe.skipIf(!hasTestDb)('billing integration', () => {
  beforeEach(resetTestDb);
  afterAll(closeTestDb);

  async function makeInvoice(serverId: string, over: Record<string, unknown> = {}) {
    return createCryptoInvoice(testDb(), {
      serverId,
      plan: 'community',
      period: 'monthly',
      periodDays: 30,
      chain: 'ethereum',
      token: 'USDC',
      toAddress: '0x0000000000000000000000000000000000000001',
      amountUsdCents: 1900,
      expectedTokenAmount: `19${Math.floor(Math.random() * 1e6)}`,
      expiresAt: new Date(Date.now() + HOUR),
      createdByDiscordId: snowflake(),
      ...over,
    } as never);
  }

  describe('settleCryptoInvoice', () => {
    it('marks paid and grants the plan together', async () => {
      const server = await makeServer();
      const invoice = await makeInvoice(server.id);

      const res = await settleCryptoInvoice(testDb(), {
        invoiceId: invoice.id,
        serverId: server.id,
        plan: 'community',
        periodDays: 30,
        txHash: `0x${'a'.repeat(64)}`,
        discordUserId: snowflake(),
      });

      expect(res.settled).toBe(true);
      const sub = await getSubscription(testDb(), server.id);
      expect(sub.plan).toBe('community');
      expect(sub.currentPeriodEnd!.getTime()).toBeGreaterThan(Date.now());
    });

    it('rolls the settlement back when the grant fails', async () => {
      const server = await makeServer();
      const invoice = await makeInvoice(server.id);

      // A non-existent server id makes extendSubscription violate its FK, which
      // is the stand-in for "anything after markInvoicePaid failed".
      await expect(
        settleCryptoInvoice(testDb(), {
          invoiceId: invoice.id,
          serverId: '00000000-0000-0000-0000-000000000000',
          plan: 'community',
          periodDays: 30,
          txHash: `0x${'b'.repeat(64)}`,
          discordUserId: snowflake(),
        }),
      ).rejects.toThrow();

      // The critical assertion: the invoice must still be payable. Before the
      // transaction it would be 'paid' with its tx hash burned, and the customer
      // could never retry — funds gone.
      const [after] = await testDb()
        .select()
        .from(cryptoInvoices)
        .where(eq(cryptoInvoices.id, invoice.id));
      expect(after!.status).toBe('pending');
      expect(after!.txHash).toBeNull();
    });

    it('lets only one of two concurrent verifies grant access', async () => {
      const server = await makeServer();
      const invoice = await makeInvoice(server.id);

      const attempt = (hash: string) =>
        settleCryptoInvoice(testDb(), {
          invoiceId: invoice.id,
          serverId: server.id,
          plan: 'community',
          periodDays: 30,
          txHash: hash,
          discordUserId: snowflake(),
        }).catch(() => ({ settled: false, currentPeriodEnd: null }));

      const results = await Promise.all([
        attempt(`0x${'c'.repeat(64)}`),
        attempt(`0x${'d'.repeat(64)}`),
      ]);

      expect(results.filter((r) => r.settled)).toHaveLength(1);
    });

    it('refuses to reuse a tx hash across invoices', async () => {
      const server = await makeServer();
      const a = await makeInvoice(server.id);
      const b = await makeInvoice(server.id);
      const hash = `0x${'e'.repeat(64)}`;

      await markInvoicePaid(testDb(), a.id, hash);
      await expect(markInvoicePaid(testDb(), b.id, hash)).rejects.toThrow();
    });
  });

  describe('promo redemption caps', () => {
    async function makePromo(maxRedemptions: number | null) {
      const [row] = await testDb()
        .insert(promoCodes)
        .values({
          code: `TEST${seqCode()}`,
          kind: 'percent',
          value: 50,
          maxRedemptions,
          createdByDiscordId: snowflake(),
        })
        .returning();
      return row!;
    }
    let n = 0;
    const seqCode = () => `${(n += 1)}`;

    it('honours the cap under concurrent claims', async () => {
      const promo = await makePromo(1);

      // Ten simultaneous checkouts against a one-use code. The old
      // check-then-increment let every one of them through.
      const claims = await Promise.all(
        Array.from({ length: 10 }, () => claimPromoRedemption(testDb(), promo.id)),
      );

      expect(claims.filter(Boolean)).toHaveLength(1);
      const [after] = await testDb().select().from(promoCodes).where(eq(promoCodes.id, promo.id));
      expect(after!.redemptionCount).toBe(1);
    });

    it('allows unlimited claims when maxRedemptions is null', async () => {
      const promo = await makePromo(null);
      const claims = await Promise.all(
        Array.from({ length: 5 }, () => claimPromoRedemption(testDb(), promo.id)),
      );
      expect(claims.every(Boolean)).toBe(true);
    });

    it('releases a claim without dropping below zero', async () => {
      const promo = await makePromo(2);
      await claimPromoRedemption(testDb(), promo.id);
      await releasePromoRedemption(testDb(), promo.id);
      await releasePromoRedemption(testDb(), promo.id);

      const [after] = await testDb().select().from(promoCodes).where(eq(promoCodes.id, promo.id));
      expect(after!.redemptionCount).toBe(0);
    });

    it('refuses claims on an inactive code', async () => {
      const promo = await makePromo(5);
      await testDb().update(promoCodes).set({ active: false }).where(eq(promoCodes.id, promo.id));
      expect(await claimPromoRedemption(testDb(), promo.id)).toBe(false);
    });
  });

  describe('invoice amount uniqueness', () => {
    it('rejects a second pending invoice with the same exact amount', async () => {
      const server = await makeServer();
      const amount = '19000042';
      await makeInvoice(server.id, { expectedTokenAmount: amount });

      // Exact-amount matching is what binds a transfer to one invoice; two live
      // invoices sharing an amount would make a payment ambiguous.
      await expect(makeInvoice(server.id, { expectedTokenAmount: amount })).rejects.toThrow();
    });

    it('frees the amount once the first invoice is no longer pending', async () => {
      const server = await makeServer();
      const amount = '19000043';
      const first = await makeInvoice(server.id, { expectedTokenAmount: amount });
      await markInvoicePaid(testDb(), first.id, `0x${'f'.repeat(64)}`);

      await expect(
        makeInvoice(server.id, { expectedTokenAmount: amount }),
      ).resolves.toBeTruthy();
    });
  });

  describe('reconciliation', () => {
    it('reports nothing when every paid invoice granted access', async () => {
      const server = await makeServer();
      const invoice = await makeInvoice(server.id);
      await settleCryptoInvoice(testDb(), {
        invoiceId: invoice.id,
        serverId: server.id,
        plan: 'community',
        periodDays: 30,
        txHash: `0x${'1'.repeat(64)}`,
        discordUserId: snowflake(),
      });

      expect(await findUnreconciledPayments(testDb())).toHaveLength(0);
    });

    it('flags a paid invoice whose subscription was never created', async () => {
      const server = await makeServer();
      const invoice = await makeInvoice(server.id);
      // Simulate the pre-transaction partial write.
      await markInvoicePaid(testDb(), invoice.id, `0x${'2'.repeat(64)}`);

      const findings = await findUnreconciledPayments(testDb());
      expect(findings).toHaveLength(1);
      expect(findings[0]!.reason).toBe('no_subscription');
      expect(findings[0]!.invoiceId).toBe(invoice.id);
    });

    it('flags a grant that is shorter than the period purchased', async () => {
      const server = await makeServer();
      const invoice = await makeInvoice(server.id, { periodDays: 365 });
      await markInvoicePaid(testDb(), invoice.id, `0x${'3'.repeat(64)}`);
      await testDb().insert(subscriptions).values({
        serverId: server.id,
        plan: 'community',
        status: 'active',
        // Only a month granted against an annual purchase.
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * HOUR),
      });

      const findings = await findUnreconciledPayments(testDb());
      expect(findings.map((f) => f.reason)).toContain('period_too_short');
    });
  });
});
