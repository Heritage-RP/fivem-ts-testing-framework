import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setupFiveM, teardownFiveM, resetFiveM, mockNative } from "../src/index";

describe("native registry", () => {
  afterEach(() => {
    teardownFiveM();
  });

  it("installs every native with a type-correct default return value", () => {
    setupFiveM({ environment: "client" });

    expect((globalThis as any).DoesEntityExist(1)).toBe(false);
    expect((globalThis as any).GetEntityCoords(1, true)).toEqual([]);
    expect((globalThis as any).GetHashKey("foo")).toBe(0);
    expect((globalThis as any).GetPlayerName(1)).toBe("");
  });

  it("answers IsDuplicityVersion correctly per environment", () => {
    setupFiveM({ environment: "client" });
    expect((globalThis as any).IsDuplicityVersion()).toBe(false);
    teardownFiveM();

    setupFiveM({ environment: "server" });
    expect((globalThis as any).IsDuplicityVersion()).toBe(true);
  });

  it("lets a test override a native's behavior like any vitest mock", () => {
    setupFiveM({ environment: "client" });

    mockNative("GetPlayerName").mockReturnValue("Jeremy");

    expect((globalThis as any).GetPlayerName(1)).toBe("Jeremy");
    expect(mockNative("GetPlayerName")).toHaveBeenCalledWith(1);
  });

  it("supports mocking natives outside the generated registry (e.g. raw hash natives)", () => {
    setupFiveM({ environment: "client" });

    mockNative("N_0xdeadbeef").mockReturnValue(42);
    expect((globalThis as any).N_0xdeadbeef()).toBe(42);
  });

  it("returns a fresh array/tuple instance on every call, so mutating one result doesn't leak into the next", () => {
    setupFiveM({ environment: "client" });

    const first = (globalThis as any).GetEntityCoords(1, true);
    first.push(999);

    const second = (globalThis as any).GetEntityCoords(1, true);
    expect(second).toEqual([]);
  });

  it("resetFiveM clears call history but keeps configured default values", () => {
    setupFiveM({ environment: "client" });

    (globalThis as any).GetHashKey("foo");
    expect(mockNative("GetHashKey")).toHaveBeenCalledTimes(1);

    resetFiveM();

    expect(mockNative("GetHashKey")).toHaveBeenCalledTimes(0);
    expect((globalThis as any).IsDuplicityVersion()).toBe(false);
  });

  it("removes the installed globals on teardown", () => {
    setupFiveM({ environment: "client" });
    expect(typeof (globalThis as any).GetHashKey).toBe("function");

    teardownFiveM();
    expect((globalThis as any).GetHashKey).toBeUndefined();
  });
});
