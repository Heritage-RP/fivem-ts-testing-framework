import { describe, expect, it, vi } from "vitest";
import { mockOxCorePlayer } from "../../src/ox_core";
import { registerPoliceCommand } from "./police-command.server";

// Note: no beforeEach(() => setupFiveM(...)) here — this project's
// vitest.config.ts wires natives + the ox_core preset via `setupFiles`
// instead, because `@overextended/ox_core/server` reads `exports.ox_core`
// at import time (see src/ox_core/index.ts's doc comment). That setupFiles
// entry also handles per-test reinstall/teardown.
describe("police-command.server (real @overextended/ox_core)", () => {
  it("lets a police officer arrest someone", () => {
    mockOxCorePlayer(1, { charId: 10 }, { getGroup: (name: string) => (name === "police" ? 3 : 0) });
    (globalThis as any).source = 1;

    registerPoliceCommand();

    const chatMessage = vi.fn();
    (globalThis as any).on("chat:addMessage", chatMessage);

    (globalThis as any).TriggerEvent("command:arrest", 42);

    expect(chatMessage).toHaveBeenCalledWith("Arrested player 42.");
  });

  it("refuses a non-police player", () => {
    mockOxCorePlayer(2, { charId: 20 }, { getGroup: () => 0 });
    (globalThis as any).source = 2;

    registerPoliceCommand();

    const chatMessage = vi.fn();
    (globalThis as any).on("chat:addMessage", chatMessage);

    (globalThis as any).TriggerEvent("command:arrest", 42);

    expect(chatMessage).toHaveBeenCalledWith("You are not authorized to do this.");
  });

  it("refuses when the player isn't known to ox_core at all", () => {
    (globalThis as any).source = 999;

    registerPoliceCommand();

    const chatMessage = vi.fn();
    (globalThis as any).on("chat:addMessage", chatMessage);

    (globalThis as any).TriggerEvent("command:arrest", 42);

    expect(chatMessage).toHaveBeenCalledWith("You are not authorized to do this.");
  });
});
