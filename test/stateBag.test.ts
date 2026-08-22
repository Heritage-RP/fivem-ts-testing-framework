import { afterEach, describe, expect, it } from "vitest";
import { setupFiveM, teardownFiveM } from "../src/index";

describe("state bags", () => {
  afterEach(() => {
    teardownFiveM();
  });

  it("GlobalState supports both .set() and direct property reads", () => {
    setupFiveM({ environment: "server" });

    (globalThis as any).GlobalState.set("weather", "CLEAR", true);
    expect((globalThis as any).GlobalState.weather).toBe("CLEAR");
  });

  it("Entity()/Player() return a stable state bag per handle", () => {
    setupFiveM({ environment: "server" });

    (globalThis as any).Entity(101).state.set("health", 100);
    expect((globalThis as any).Entity(101).state.health).toBe(100);
    expect((globalThis as any).Entity(202).state.health).toBeUndefined();
  });

  it("NewStateBag returns the same bag for the same name", () => {
    setupFiveM({ environment: "server" });

    const first = (globalThis as any).NewStateBag("bucket");
    first.set("count", 3);

    const second = (globalThis as any).NewStateBag("bucket");
    expect(second.count).toBe(3);
  });
});
