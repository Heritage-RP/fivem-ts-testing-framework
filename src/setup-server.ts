/**
 * For Vitest's `test.setupFiles`, not for importing directly in a test file.
 * See src/setup-client.ts for why this exists.
 */
import { beforeEach, afterEach } from "vitest";
import { setupFiveM, teardownFiveM } from "./index";

setupFiveM({ environment: "server" });

beforeEach(() => {
  setupFiveM({ environment: "server" });
});

afterEach(() => {
  teardownFiveM();
});
