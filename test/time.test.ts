import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupFiveM, teardownFiveM, resetFiveM, advanceGameTime } from "../src/index";

describe("time", () => {
  afterEach(() => {
    vi.useRealTimers();
    teardownFiveM();
  });

  it("GetGameTimer advances when Vitest's fake timers advance", async () => {
    setupFiveM({ environment: "client" });
    vi.useFakeTimers();

    const before = (globalThis as any).GetGameTimer();
    await advanceGameTime(5000);

    expect((globalThis as any).GetGameTimer() - before).toBe(5000);
  });

  it("Wait() and GetGameTimer stay in sync under fake timers", async () => {
    setupFiveM({ environment: "client" });
    vi.useFakeTimers();

    const start = (globalThis as any).GetGameTimer();
    const waited = (globalThis as any).Wait(2000).then(() => (globalThis as any).GetGameTimer());

    await advanceGameTime(2000);

    expect(await waited).toBe(start + 2000);
  });

  it("GetGameTimer starts near zero again after resetFiveM/setupFiveM", async () => {
    setupFiveM({ environment: "client" });
    vi.useFakeTimers();
    await advanceGameTime(10_000);
    expect((globalThis as any).GetGameTimer()).toBeGreaterThanOrEqual(10_000);

    resetFiveM();
    setupFiveM({ environment: "client" });

    expect((globalThis as any).GetGameTimer()).toBeLessThan(10_000);
  });

  it("GetNetworkTime reports whole seconds", async () => {
    setupFiveM({ environment: "client" });
    vi.useFakeTimers();

    await advanceGameTime(3_500);

    expect((globalThis as any).GetNetworkTime()).toBe(3);
  });
});
