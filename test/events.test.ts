import { afterEach, describe, expect, it, vi } from "vitest";
import { setupFiveM, teardownFiveM } from "../src/index";

describe("events", () => {
  afterEach(() => {
    teardownFiveM();
  });

  it("delivers TriggerEvent/emit to handlers registered with on/AddEventHandler", () => {
    setupFiveM({ environment: "client" });
    const handler = vi.fn();

    (globalThis as any).on("my:event", handler);
    (globalThis as any).TriggerEvent("my:event", 1, "two");

    expect(handler).toHaveBeenCalledWith(1, "two");
  });

  it("delivers TriggerServerEvent/emitNet to handlers registered with onNet", () => {
    setupFiveM({ environment: "server" });
    const handler = vi.fn();

    (globalThis as any).onNet("player:action", handler);
    (globalThis as any).TriggerServerEvent("player:action", "jump");

    expect(handler).toHaveBeenCalledWith("jump");
  });

  it("delivers TriggerClientEvent to local handlers, ignoring the target arg", () => {
    setupFiveM({ environment: "server" });
    const handler = vi.fn();

    (globalThis as any).on("notify", handler);
    (globalThis as any).TriggerClientEvent("notify", 5, "hello");

    expect(handler).toHaveBeenCalledWith("hello");
  });

  it("RegisterNetEvent optionally attaches a handler and is queryable", async () => {
    setupFiveM({ environment: "client" });
    const { isNetEventRegistered } = await import("../src/index");
    const handler = vi.fn();

    (globalThis as any).RegisterNetEvent("net:thing", handler);
    (globalThis as any).emitNet("net:thing", 7);

    expect(handler).toHaveBeenCalledWith(7);
    expect(isNetEventRegistered("net:thing")).toBe(true);
  });

  it("removeEventListener stops further delivery", () => {
    setupFiveM({ environment: "client" });
    const handler = vi.fn();

    (globalThis as any).on("stop:me", handler);
    (globalThis as any).removeEventListener("stop:me", handler);
    (globalThis as any).TriggerEvent("stop:me");

    expect(handler).not.toHaveBeenCalled();
  });

  it("exposes a settable `source` for simulating a specific sender", () => {
    setupFiveM({ environment: "server" });

    (globalThis as any).source = 42;
    expect((globalThis as any).source).toBe(42);
  });
});
