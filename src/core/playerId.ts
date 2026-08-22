/**
 * FiveM player/source ids are used interchangeably as `number` and
 * numeric `string` throughout the ecosystem — natives type server-side
 * `playerSrc` as `string`, but scripts constantly pass the `number` they
 * already have (ox_core's own `OxPlayer.source` is typed `number | string`
 * for exactly this reason). Anything keyed by player id (state bags, the
 * world's player->ped mapping) normalizes through this first so `1` and
 * `"1"` resolve to the same entry.
 */
export function normalizePlayerId(id: number | string): string {
  return String(id);
}
