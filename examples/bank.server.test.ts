import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupFiveM, teardownFiveM } from "../src/index";
import { registerBank } from "./bank.server";

describe("bank.server", () => {
  beforeEach(() => {
    setupFiveM({ environment: "server" });
  });

  afterEach(() => {
    teardownFiveM();
  });

  it("withdraws from the player's balance and notifies them", () => {
    registerBank();

    (globalThis as any).Player(7).state.set("balance", 100);
    (globalThis as any).source = 7;

    const notify = vi.fn();
    (globalThis as any).on("bank:notify", notify);
    (globalThis as any).TriggerEvent("bank:withdraw", 40);

    expect((globalThis as any).Player(7).state.balance).toBe(60);
    expect(notify).toHaveBeenCalledWith("Withdrew $40");
  });

  it("refuses to withdraw more than the balance", () => {
    registerBank();

    (globalThis as any).Player(7).state.set("balance", 10);
    (globalThis as any).source = 7;

    const notify = vi.fn();
    (globalThis as any).on("bank:notify", notify);
    (globalThis as any).TriggerEvent("bank:withdraw", 40);

    expect((globalThis as any).Player(7).state.balance).toBe(10);
    expect(notify).toHaveBeenCalledWith("Insufficient funds");
  });

  it("exposes getBalance as an export", () => {
    registerBank();

    (globalThis as any).Player(7).state.set("balance", 250);

    expect((globalThis as any).exports["test-resource"].getBalance(7)).toBe(250);
  });
});
