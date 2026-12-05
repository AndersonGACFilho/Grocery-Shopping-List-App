/** Runs fire-and-forget tasks one after another, in the order they were queued. */
export interface SerialQueue {
  run(task: () => Promise<unknown>): void;
  /** Resolves once every task queued so far has settled. */
  idle(): Promise<void>;
}

export function createSerialQueue(onError: (error: unknown) => void = () => undefined): SerialQueue {
  let tail: Promise<void> = Promise.resolve();
  return {
    run(task) {
      tail = tail.then(task).then(() => undefined, onError);
    },
    idle() {
      return tail;
    },
  };
}
