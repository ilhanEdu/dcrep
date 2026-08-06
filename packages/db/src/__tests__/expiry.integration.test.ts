/**
 * Integration tests for the plan-expiry downgrade.
 *
 * The audit found the daily expiry job listed expired servers and then wrote
 * `plan='free', current_period_end=null` to each in a loop. That is a
 * check-then-act race on the one path that must never lose one: a customer who
 * renews after the list is read but before their row is reached had the period
 * they just paid for overwritten with null.
 *
 * The renewal-wins test below fails against the pre-fix code.
 */

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { closeTestDb, hasTestDb, makeServer, resetTestDb, testDb } from './helpers/testdb';
import { servers, subscriptions } from '../schema/index';
import { downgradeExpiredPaidServers, expiredPaidServers } from '../queries/platform';
import { extendSubscription, getSubscription, upsertSubscription } from '../queries/web';

const DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!hasTestDb)('plan expiry downgrade', () => {
  beforeEach(resetTestDb);
  afterAll(closeTestDb);

  /** A server on a paid plan whose period ended `daysAgo` days ago. */
  async function makeExpiredPaidServer(daysAgo = 1) {
    const server = await makeServer();
    await upsertSubscription(testDb(), {
      serverId: server.id,
      plan: 'community',
      status: 'active',
      currentPeriodEnd: new Date(Date.now() - daysAgo * DAY),
    });
    return server;
  }

  it('downgrades a server whose paid period has ended', async () => {
    const server = await makeExpiredPaidServer();

    const ids = await downgradeExpiredPaidServers(testDb());

    expect(ids).toContain(server.id);
    const sub = await getSubscription(testDb(), server.id);
    expect(sub.plan).toBe('free');
    expect(sub.currentPeriodEnd).toBeNull();
  });

  it('leaves a server whose paid period is still running', async () => {
    const server = await makeServer();
    await upsertSubscription(testDb(), {
      serverId: server.id,
      plan: 'community',
      status: 'active',
      currentPeriodEnd: new Date(Date.now() + 10 * DAY),
    });

    const ids = await downgradeExpiredPaidServers(testDb());

    expect(ids).not.toContain(server.id);
    expect((await getSubscription(testDb(), server.id)).plan).toBe('community');
  });

  it('does not erase a renewal that lands after the expired list was read', async () => {
    // This is the regression. Read the candidate list first — exactly what the
    // old worker did — then let the customer pay, then run the downgrade.
    const server = await makeExpiredPaidServer();
    const candidates = await expiredPaidServers(testDb());
    expect(candidates).toContain(server.id);

    // The customer renews in the window between the read and the write.
    await extendSubscription(testDb(), server.id, 'community', 30);

    const ids = await downgradeExpiredPaidServers(testDb());

    // Their paid period must survive: the conditional UPDATE no longer matches.
    expect(ids).not.toContain(server.id);
    const sub = await getSubscription(testDb(), server.id);
    expect(sub.plan).toBe('community');
    expect(sub.currentPeriodEnd).not.toBeNull();
    expect(sub.currentPeriodEnd!.getTime()).toBeGreaterThan(Date.now());
  });

  it('keeps servers.plan in step with the subscription', async () => {
    const server = await makeExpiredPaidServer();

    await downgradeExpiredPaidServers(testDb());

    const [row] = await testDb()
      .select({ plan: servers.plan })
      .from(servers)
      .where(eq(servers.id, server.id))
      .limit(1);
    expect(row?.plan).toBe('free');
  });

  it('is idempotent — a second run downgrades nothing', async () => {
    await makeExpiredPaidServer();

    const first = await downgradeExpiredPaidServers(testDb());
    const second = await downgradeExpiredPaidServers(testDb());

    expect(first.length).toBe(1);
    expect(second).toEqual([]);
  });

  it('downgrades every expired server in one statement', async () => {
    const a = await makeExpiredPaidServer(1);
    const b = await makeExpiredPaidServer(5);

    const ids = await downgradeExpiredPaidServers(testDb());

    expect(ids).toHaveLength(2);
    expect(ids).toEqual(expect.arrayContaining([a.id, b.id]));
    const remaining = await testDb()
      .select({ id: subscriptions.serverId })
      .from(subscriptions)
      .where(eq(subscriptions.plan, 'community'));
    expect(remaining).toEqual([]);
  });
});
