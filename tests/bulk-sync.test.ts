import test from "node:test";
import assert from "node:assert/strict";
import { FatalSyncError, runBulkSync } from "../src/lib/bulk-sync.ts";

const failOn = (bad: number[], error = new Error("x")) => async (n: number) => {
  if (bad.includes(n)) throw error;
};

test("carries on after a single failure and reports it", async () => {
  const progress: number[] = [];
  const result = await runBulkSync([1, 2, 3], failOn([2]), { onProgress: (n) => progress.push(n) });
  assert.deepEqual(result, { done: 2, failed: [{ number: 2, error: "x" }], stopped: null });
  assert.deepEqual(progress, [1, 2, 3]);
});

test("stops at once on a fatal error, and after three failures in a row", async () => {
  const fatal = await runBulkSync([1, 2, 3], failOn([1], new FatalSyncError("full")));
  assert.equal(fatal.failed.length, 1);
  assert.equal(fatal.stopped, "full");
  assert.equal((await runBulkSync([1, 2, 3, 4, 5], failOn([1, 2, 3, 4, 5]))).failed.length, 3);
  assert.equal((await runBulkSync([1, 2, 3, 4, 5], failOn([1, 2, 4, 5]))).stopped, null);
});

test("can be stopped between PRs", async () => {
  let synced = 0;
  const result = await runBulkSync([1, 2, 3], async () => { synced++; }, { shouldStop: () => synced === 1 });
  assert.equal(result.done, 1);
  assert.equal(result.stopped, "Stopped by you.");
});
