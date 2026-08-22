import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupFiveM, teardownFiveM, mockNative, spawnPlayerPed, getEntityState, advanceGameTime } from "../src/index";
import { registerHealCommand } from "./cooldown.client";

// Note: registerHealCommand's `lastUsed` cache is module-level state owned
// by the script under test, not by this framework - GetGameTimer() resets
// to ~0 every setupFiveM(), but that cache doesn't, since we have no way
// to know it exists. Splitting "heals" and "denies, then allows after the
// cooldown" into separate `it()` blocks would let the second test see a
// stale timestamp left over from the first and always get denied. Telling
// the whole story in one test avoids that entirely.
describe("cooldown.client", () => {
  beforeEach(() => {
    setupFiveM({ environment: "client" });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    teardownFiveM();
  });

  it("heals on first use, denies immediate reuse, then allows it once the cooldown elapses", async () => {
    mockNative("PlayerId").mockReturnValue(1);
    const ped = spawnPlayerPed(1, { health: 50 });
    registerHealCommand();

    const used = vi.fn();
    const denied = vi.fn();
    (globalThis as any).on("heal:used", used);
    (globalThis as any).on("heal:denied", denied);

    (globalThis as any).TriggerEvent("heal:use");
    expect(used).toHaveBeenCalledTimes(1);
    expect(getEntityState(ped)?.health).toBe(200);

    (globalThis as any).SetEntityHealth(ped, 10);
    (globalThis as any).TriggerEvent("heal:use");
    expect(denied).toHaveBeenCalledTimes(1);
    expect(denied).toHaveBeenCalledWith(30_000);
    expect(getEntityState(ped)?.health).toBe(10); // unchanged - still on cooldown

    await advanceGameTime(29_999);
    (globalThis as any).TriggerEvent("heal:use");
    expect(used).toHaveBeenCalledTimes(1); // still denied at 29.999s
    expect(denied).toHaveBeenCalledTimes(2);

    await advanceGameTime(1);
    (globalThis as any).TriggerEvent("heal:use");
    expect(used).toHaveBeenCalledTimes(2); // allowed right at 30s
    expect(getEntityState(ped)?.health).toBe(200);
  });
});
