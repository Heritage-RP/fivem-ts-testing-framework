import { afterEach, describe, expect, it, vi } from "vitest";
import { setupFiveM, teardownFiveM, advanceTick } from "../src/index";

describe("threads", () => {
  afterEach(() => {
    teardownFiveM();
  });

  it("CreateThread runs its callback and can be awaited", async () => {
    setupFiveM({ environment: "client" });
    const ran = vi.fn();

    await (globalThis as any).CreateThread(async () => {
      await (globalThis as any).Wait(0);
      ran();
    });

    expect(ran).toHaveBeenCalled();
  });

  it("setTick registers a callback advanceTick can drive manually", async () => {
    setupFiveM({ environment: "client" });
    const tick = vi.fn();

    (globalThis as any).setTick(tick);
    await advanceTick();
    await advanceTick();

    expect(tick).toHaveBeenCalledTimes(2);
  });

  it("clearTick stops further ticks", async () => {
    setupFiveM({ environment: "client" });
    const tick = vi.fn();

    const id = (globalThis as any).setTick(tick);
    (globalThis as any).clearTick(id);
    await advanceTick();

    expect(tick).not.toHaveBeenCalled();
  });
});
