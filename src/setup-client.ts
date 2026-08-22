/**
 * For Vitest's `test.setupFiles`, not for importing directly in a test file.
 *
 * `beforeEach(() => setupFiveM(...))` inside your own test file installs
 * natives too late for any dependency (or your own code) that touches a
 * native or `exports` at *module-evaluation time* rather than inside a
 * function — ES module imports are evaluated before any hook runs, so by
 * the time `beforeEach` fires, an eagerly-evaluated dependency has already
 * crashed. `setupFiles` runs before the test file's own imports evaluate,
 * so the synchronous call below fixes that. The `beforeEach`/`afterEach`
 * pair then still gives every individual test a fresh install, exactly
 * like calling `setupFiveM`/`teardownFiveM` yourself. See README
 * "Top-level native calls in dependencies".
 */
import { beforeEach, afterEach } from "vitest";
import { setupFiveM, teardownFiveM } from "./index";

setupFiveM({ environment: "client" });

beforeEach(() => {
  setupFiveM({ environment: "client" });
});

afterEach(() => {
  teardownFiveM();
});
