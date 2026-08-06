/**
 * Integration tests for the activation funnel.
 *
 * The pre-fix `funnelCounts` grouped each event independently over a trailing
 * window, and /admin divided adjacent stages to get a conversion rate. That
 * compared unrelated populations: a server that installed before the window and
 * paid inside it counted toward "Paid" but not "Installed", so a later stage
 * could exceed an earlier one and the rate could read over 100%.
 *
 * `cohortFunnel` anchors every stage to one fixed cohort. The first test below
 * is the exact scenario that produced the nonsense number.
 */

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { closeTestDb, hasTestDb, makeServer, resetTestDb, testDb } from './helpers/testdb';
import { funnelEvents } from '../schema/index';
import { cohortFunnel } from '../queries/ops';

const DAY_MS = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY_MS);

describe.skipIf(!hasTestDb)('cohort funnel', () => {
  beforeEach(resetTestDb);
  afterAll(closeTestDb);

  async function event(serverId: string | null, name: string, at: Date) {
    await testDb().insert(funnelEvents).values({ serverId, event: name, createdAt: at });
  }

  const stage = (f: Awaited<ReturnType<typeof cohortFunnel>>, name: string) =>
    f.stages.find((s) => s.event === name)!;

  it('excludes servers that installed before the window', async () => {
    // The regression case: installed 60 days ago, paid yesterday. The old code
    // counted this server under "Paid" with nothing under "Installed".
    const old = await makeServer();
    await event(old.id, 'server_registered', daysAgo(60));
    await event(old.id, 'plan_activated', daysAgo(1));

    const funnel = await cohortFunnel(testDb(), 30);

    expect(funnel.cohortSize).toBe(0);
    expect(stage(funnel, 'plan_activated').servers).toBe(0);
  });

  it('never reports a stage above 100% of the cohort', async () => {
    const inside = await makeServer();
    const outside = await makeServer();
    await event(inside.id, 'server_registered', daysAgo(10));
    await event(inside.id, 'plan_activated', daysAgo(2));
    // Out-of-cohort server also paying inside the window — the inflating row.
    await event(outside.id, 'server_registered', daysAgo(90));
    await event(outside.id, 'plan_activated', daysAgo(2));

    const funnel = await cohortFunnel(testDb(), 30);

    expect(funnel.cohortSize).toBe(1);
    for (const s of funnel.stages) {
      expect(s.ofCohort).toBeLessThanOrEqual(1);
      expect(s.servers).toBeLessThanOrEqual(funnel.cohortSize);
    }
  });

  it('counts each stage a cohort server reached', async () => {
    const a = await makeServer();
    const b = await makeServer();
    await event(a.id, 'server_registered', daysAgo(5));
    await event(a.id, 'setup_completed', daysAgo(4));
    await event(a.id, 'plan_activated', daysAgo(3));
    await event(b.id, 'server_registered', daysAgo(5));
    await event(b.id, 'setup_completed', daysAgo(4));

    const funnel = await cohortFunnel(testDb(), 30);

    expect(funnel.cohortSize).toBe(2);
    expect(stage(funnel, 'server_registered').servers).toBe(2);
    expect(stage(funnel, 'setup_completed').servers).toBe(2);
    expect(stage(funnel, 'plan_activated').servers).toBe(1);
    expect(stage(funnel, 'plan_activated').ofCohort).toBeCloseTo(0.5);
  });

  it('ignores events that predate the server joining the cohort', async () => {
    // A server that installs, is removed, and reinstalls should not carry its
    // prior activation forward into the new cohort's numbers.
    const s = await makeServer();
    await event(s.id, 'setup_completed', daysAgo(50));
    await event(s.id, 'server_registered', daysAgo(5));

    const funnel = await cohortFunnel(testDb(), 30);

    expect(funnel.cohortSize).toBe(1);
    expect(stage(funnel, 'setup_completed').servers).toBe(0);
  });

  it('reports an empty cohort rather than dividing by zero', async () => {
    const funnel = await cohortFunnel(testDb(), 30);

    expect(funnel.cohortSize).toBe(0);
    expect(funnel.stages).toHaveLength(6);
    for (const s of funnel.stages) expect(s.ofCohort).toBe(0);
  });
});
