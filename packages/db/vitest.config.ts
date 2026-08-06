import { defineConfig } from 'vitest/config';

/**
 * The integration suite shares ONE database and truncates it in `beforeEach`
 * (see `__tests__/helpers/testdb.ts`). Vitest runs test files in parallel by
 * default, so a second file's truncate lands in the middle of the first file's
 * test — producing failures that look like scoring, billing and retention bugs
 * but are only the files deleting each other's fixtures.
 *
 * Running against a real Postgres surfaced this immediately: 34 of 39 tests
 * failed in parallel and 34 passed serially, with no code change in between.
 *
 * File-level parallelism is therefore disabled here rather than in the test
 * command, so it holds however the suite is invoked — locally or in CI.
 */
export default defineConfig({
  test: {
    fileParallelism: false,
  },
});
