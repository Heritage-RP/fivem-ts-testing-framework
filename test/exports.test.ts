import { afterEach, describe, expect, it } from "vitest";
import { setupFiveM, teardownFiveM, mockNative, mockExport } from "../src/index";

describe("exports", () => {
  afterEach(() => {
    teardownFiveM();
  });

  it("registers an export under the current resource name and calling it back via exports() works", () => {
    setupFiveM({ environment: "client" });
    mockNative("GetCurrentResourceName").mockReturnValue("my-resource");

    (globalThis as any).exports("addOne", (n: number) => n + 1);

    expect((globalThis as any).exports["my-resource"].addOne(41)).toBe(42);
  });

  it("mockExport lets a test stub another resource's export", () => {
    setupFiveM({ environment: "client" });

    mockExport("inventory", "getItemCount", (_item: string) => 3);

    expect((globalThis as any).exports.inventory.getItemCount("water")).toBe(3);
  });
});
