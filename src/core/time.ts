/**
 * Lets a test simulate time passing — cooldowns, status decay, "every N
 * minutes" scheduled logic — without actually waiting.
 *
 * This leans entirely on Vitest's own fake timers rather than
 * reimplementing them: `Wait` (threads.ts) is built on the real global
 * `setTimeout`, so once a test calls `vi.useFakeTimers()`, `Wait` and any
 * of your own code's `setTimeout`/`setInterval` calls are automatically
 * intercepted — nothing in this framework needs to change for that part.
 * `Date.now()` advances together with the timer queue under fake timers
 * too, which is what `GetGameTimer`/`GetNetworkTime` are wired to here, so
 * a native reading "how long has it been" advances consistently with
 * `Wait`-based code and real elapsed-time checks in the same test.
 *
 * ```ts
 * vi.useFakeTimers();
 * // ... call code that does `if (GetGameTimer() - lastUsed < cooldownMs) return;`
 * await advanceGameTime(cooldownMs);
 * // ... the cooldown has now "elapsed"
 * vi.useRealTimers(); // see README "Time" for why this matters
 * ```
 */
import { vi } from "vitest";
import { isNativeInstalled, mockNative } from "./nativeRegistry";

let sessionStart = Date.now();

const TIME_NATIVES: Record<string, (...args: any[]) => unknown> = {
  GetGameTimer: () => Date.now() - sessionStart,
  GetNetworkTime: () => Math.floor((Date.now() - sessionStart) / 1000),
};

/** Wires GetGameTimer/GetNetworkTime to a fresh "session start" (only overriding natives the mocked environment actually declares). Call from setupFiveM. */
export function installTimeNatives(): void {
  sessionStart = Date.now();
  for (const [name, implementation] of Object.entries(TIME_NATIVES)) {
    if (isNativeInstalled(name)) {
      mockNative(name).mockImplementation(implementation);
    }
  }
}

export function resetTime(): void {
  sessionStart = Date.now();
}

/**
 * Advances Vitest's fake timers by `ms` — a FiveM-testing-flavored alias
 * for `vi.advanceTimersByTimeAsync(ms)`. Requires `vi.useFakeTimers()` to
 * already be active (Vitest throws a clear error naming that if not).
 */
export async function advanceGameTime(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}
