/**
 * In-process Keyed Mutex for Concurrency Control.
 * Serializes concurrent asynchronous operations sharing the same critical key
 * (e.g. `projectId:workDate:side:activityName`).
 *
 * Used to eliminate range-overlap race conditions in Node.js when simultaneous
 * requests attempt to validate and insert overlapping chainages for the same work slice.
 */
export class KeyedMutex {
  private static queues: Map<string, Promise<void>> = new Map();

  /**
   * Executes `action` inside an exclusive critical section for the given `key`.
   * Subsequent callers with the same `key` wait in FIFO order until the active action completes.
   */
  public static async runExclusive<T>(key: string, action: () => Promise<T>): Promise<T> {
    const currentQueue = this.queues.get(key) || Promise.resolve();

    let releaseLock: () => void;
    const lockAcquired = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    // Chain the next task to run after current queue settles
    const nextQueue = currentQueue
      .catch(() => {}) // Prevent previous error from breaking the chain
      .then(() => lockAcquired);

    this.queues.set(key, nextQueue);

    await currentQueue.catch(() => {});

    try {
      return await action();
    } finally {
      releaseLock!();
      if (this.queues.get(key) === nextQueue) {
        this.queues.delete(key);
      }
    }
  }
}
