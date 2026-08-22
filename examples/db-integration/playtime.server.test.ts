import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadOxMysqlSchema, truncateOxMysqlTables } from "../../src/oxmysql";
import { addPlaytime, getPlaytime } from "./playtime.server";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Note: no beforeEach(() => setupFiveM(...)) here — this project's
// vitest.config.ts wires natives + the oxmysql bridge via `setupFiles`
// (fivem-ts-testing-framework/oxmysql/setup-server), because
// @overextended/oxmysql reads `global.exports.oxmysql` at import time.
describe("playtime.server (real MariaDB, not a mock)", () => {
  beforeAll(async () => {
    await loadOxMysqlSchema(join(__dirname, "schema.sql"));
  });

  beforeEach(async () => {
    await truncateOxMysqlTables(["playtime"]);
  });

  it("starts a new identifier at the given minutes", async () => {
    await addPlaytime("license:abc", 15);

    expect(await getPlaytime("license:abc")).toBe(15);
  });

  it("accumulates minutes across multiple calls, via a real UPSERT", async () => {
    await addPlaytime("license:abc", 15);
    await addPlaytime("license:abc", 10);

    expect(await getPlaytime("license:abc")).toBe(25);
  });

  it("returns 0 for an identifier with no rows", async () => {
    expect(await getPlaytime("license:never-seen")).toBe(0);
  });

  it("keeps different identifiers separate", async () => {
    await addPlaytime("license:a", 5);
    await addPlaytime("license:b", 100);

    expect(await getPlaytime("license:a")).toBe(5);
    expect(await getPlaytime("license:b")).toBe(100);
  });
});
