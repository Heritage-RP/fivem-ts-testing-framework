/**
 * For Vitest's `test.setupFiles`. Combines `fivem-ts-testing-framework/setup-server`
 * with `installOxCorePreset()`, in the order that matters: natives and the
 * `exports` global must exist before `installOxCorePreset` registers
 * `exports.ox_core`, which in turn must exist before `@overextended/ox_core/server`
 * is imported by your test file. See src/ox_core/index.ts and
 * src/setup-server.ts for why each half of this is here.
 */
import { beforeEach, afterEach } from "vitest";
import { setupFiveM, teardownFiveM } from "../index";
import { installOxCorePreset, resetOxCorePreset } from "./index";

setupFiveM({ environment: "server" });
installOxCorePreset();

beforeEach(() => {
  setupFiveM({ environment: "server" });
  installOxCorePreset();
});

afterEach(() => {
  resetOxCorePreset();
  teardownFiveM();
});
