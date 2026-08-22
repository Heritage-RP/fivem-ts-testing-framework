/// <reference types="@citizenfx/server" />
import { oxmysql } from "@overextended/oxmysql";

/**
 * A tiny example server resource with its own custom SQL table (not part
 * of ox_core's persistence — a resource might track this itself). See
 * playtime.server.test.ts: it runs against a real MariaDB via
 * `fivem-ts-testing-framework/oxmysql`, not a mock of the SQL results.
 */
export async function addPlaytime(identifier: string, minutes: number): Promise<void> {
  await oxmysql.query(
    `INSERT INTO playtime (identifier, minutes) VALUES (:identifier, :minutes)
     ON DUPLICATE KEY UPDATE minutes = minutes + :minutes`,
    { identifier, minutes },
  );
}

export async function getPlaytime(identifier: string): Promise<number> {
  const minutes = await oxmysql.scalar<number>("SELECT minutes FROM playtime WHERE identifier = :identifier", {
    identifier,
  });
  return minutes ?? 0;
}
