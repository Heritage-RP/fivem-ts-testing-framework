/**
 * For Vitest's `test.setupFiles`. Combines `fivem-ts-testing-framework/setup-server`
 * with `installOxMysqlBridge()`, in the order that matters: natives and the
 * `exports` global must exist before `installOxMysqlBridge` registers
 * `exports.oxmysql`, which in turn must exist before any code that reads
 * it at module-evaluation time (`@overextended/oxmysql`'s own wrapper does)
 * is imported. See src/oxmysql/index.ts and src/setup-server.ts.
 *
 * The connection pool is created once and reused across tests; only the
 * `exports.oxmysql` registration (wiped by `teardownFiveM`'s `resetExports`)
 * is redone every `beforeEach`. The pool itself is closed in `afterAll` —
 * override that by importing `closeOxMysqlBridge` yourself if you need
 * different teardown timing.
 */
import { afterAll, afterEach, beforeEach } from "vitest";
import { setupFiveM, teardownFiveM } from "../index";
import { installOxMysqlBridge, closeOxMysqlBridge } from "./index";

setupFiveM({ environment: "server" });
installOxMysqlBridge();

beforeEach(() => {
  setupFiveM({ environment: "server" });
  installOxMysqlBridge();
});

afterEach(() => {
  teardownFiveM();
});

afterAll(async () => {
  await closeOxMysqlBridge();
});
