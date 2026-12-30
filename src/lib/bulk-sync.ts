/** An error that would hit every other PR too, such as a bad token or a full workspace. */
export class FatalSyncError extends Error {}

export interface BulkResult {
  done: number;
  failed: { number: number; error: string }[];
  /** Why it ended early, or null if every PR was tried. */
  stopped: string | null;
}

const MAX_FAILURES_IN_A_ROW = 3;

/** Syncs PRs one at a time, which keeps within Notion's request limits. */
export async function runBulkSync(
  numbers: number[],
  syncOne: (number: number) => Promise<void>,
  options: { onProgress?: (tried: number) => void; shouldStop?: () => boolean } = {}
): Promise<BulkResult> {
  const result: BulkResult = { done: 0, failed: [], stopped: null };
  let failuresInARow = 0;

  for (const [index, number] of numbers.entries()) {
    if (options.shouldStop?.()) {
      result.stopped = "Stopped by you.";
      break;
    }
    try {
      await syncOne(number);
      result.done++;
      failuresInARow = 0;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.failed.push({ number, error: message });
      if (error instanceof FatalSyncError || ++failuresInARow >= MAX_FAILURES_IN_A_ROW) {
        if (index < numbers.length - 1) result.stopped = message;
        break;
      }
    }
    options.onProgress?.(index + 1);
  }
  return result;
}
