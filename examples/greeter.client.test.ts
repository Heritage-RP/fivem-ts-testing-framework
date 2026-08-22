import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupFiveM, teardownFiveM, mockNative } from "../src/index";
import { registerGreeter } from "./greeter.client";

describe("greeter.client", () => {
  beforeEach(() => {
    setupFiveM({ environment: "client" });
  });

  afterEach(() => {
    teardownFiveM();
  });

  it("replies to greeter:welcome by triggering greeter:ack with both names", () => {
    mockNative("PlayerId").mockReturnValue(1);
    mockNative("GetPlayerName").mockReturnValue("Jeremy");

    registerGreeter();

    const ackHandler = vi.fn();
    (globalThis as any).on("greeter:ack", ackHandler);

    (globalThis as any).TriggerEvent("greeter:welcome", "Alex");

    expect(ackHandler).toHaveBeenCalledWith("Jeremy says hi back to Alex");
  });
});
