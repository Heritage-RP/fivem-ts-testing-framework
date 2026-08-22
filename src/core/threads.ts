/**
 * Mocks `CreateThread`, `Wait` and `setTick`/`clearTick`.
 *
 * FiveM's real scripting runtime runs `CreateThread` bodies as coroutines
 * that can synchronously "block" on `Wait` thanks to CitizenFX's fiber
 * scheduler. Node has no equivalent, so this mock approximates the same
 * shape with real async/await instead: `CreateThread` runs its callback as
 * a fire-and-forget async function, and `Wait` returns a promise that
 * resolves after the given delay. Write the logic you want to test as an
 * `async` function and `await Wait(...)` (and `await CreateThread(...)` if
 * you need to know when the thread body has finished) rather than relying
 * on true synchronous blocking.
 */

type TickCallback = () => unknown;

const tickCallbacks = new Map<number, TickCallback>();
let nextTickId = 1;

export function setTick(callback: TickCallback): number {
  const id = nextTickId++;
  tickCallbacks.set(id, callback);
  return id;
}

export function clearTick(id: number): void {
  tickCallbacks.delete(id);
}

/** Test helper: invokes every registered `setTick` callback once, awaiting any that return a promise. */
export async function advanceTick(): Promise<void> {
  for (const callback of [...tickCallbacks.values()]) {
    await callback();
  }
}

export function CreateThread(callback: () => unknown): Promise<void> {
  return Promise.resolve()
    .then(() => callback())
    .then(() => undefined)
    .catch((error) => {
      console.error("[fivem-ts-testing-framework] Unhandled error in CreateThread:", error);
    });
}

export function Wait(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function resetThreads(): void {
  tickCallbacks.clear();
  nextTickId = 1;
}
