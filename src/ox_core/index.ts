/**
 * A preset for testing resources that depend on `@overextended/ox_core`.
 *
 * ox_core's own npm package (`@overextended/ox_core`, `/client`, `/server`)
 * is a thin wrapper: every operation is really `exports.ox_core.<Name>(...)`.
 * Player/Vehicle/Account "methods" (`player.getGroup()`, `vehicle.save()`,
 * ...) are a runtime RPC bridge — ox_core's own module reads
 * `exports.ox_core.GetPlayerCalls()` **once, at module-evaluation time**,
 * and proxies every reported method name through
 * `exports.ox_core.CallPlayer(source, method, ...args)`. This preset
 * reproduces that shape: `installOxCorePreset()` must run before
 * `@overextended/ox_core/*` is imported (put it in a Vitest `setupFiles`
 * entry, after this framework's own `setupFiveM`/`setup-server` — see
 * `fivem-ts-testing-framework/ox_core/setup-server` for both in one file),
 * and the *set* of proxyable method names is fixed at that point — extend
 * it via `installOxCorePreset({ extraPlayerMethods: [...] })` if your test
 * needs a method beyond the defaults below, not by passing it to
 * `mockOxCorePlayer` later.
 *
 * Only the "read a player/vehicle/account, call a method on it" surface is
 * covered here. Mutation entrypoints like `CreateVehicle`/`CreateAccount`
 * aren't pre-stubbed — they're real exports like any other, so mock them
 * directly with `mockExport('ox_core', 'CreateVehicle', ...)` if your test
 * exercises that path.
 */
import { mockExport } from "../core/exports";
import { GlobalState } from "../core/stateBag";
import { normalizePlayerId } from "../core/playerId";

type MethodImpl = (...args: any[]) => unknown;
type MethodMap = Record<string, MethodImpl>;

// Extracted from @overextended/ox_core's server/{player,vehicle,accounts}/class.d.ts —
// the real, documented instance methods of OxPlayer/OxVehicle/OxAccount.
const DEFAULT_PLAYER_METHODS = [
  "get",
  "set",
  "emit",
  "getGroup",
  "getGroupByType",
  "getGroups",
  "hasPermission",
  "setActiveGroup",
  "setGroup",
  "getStatus",
  "getStatuses",
  "setStatus",
  "addStatus",
  "removeStatus",
  "getLicense",
  "getLicenses",
  "addLicense",
  "removeLicense",
  "updateLicense",
  "save",
  "setAsJoined",
  "logout",
  "createCharacter",
  "setActiveCharacter",
  "deleteCharacter",
  "payInvoice",
];

const DEFAULT_VEHICLE_METHODS = [
  "get",
  "set",
  "getState",
  "getStored",
  "getProperties",
  "save",
  "despawn",
  "delete",
  "remove",
  "setStored",
  "setOwner",
  "setGroup",
  "setPlate",
  "setProperties",
  "respawn",
];

const DEFAULT_ACCOUNT_METHODS = [
  "get",
  "addBalance",
  "removeBalance",
  "transferBalance",
  "depositMoney",
  "withdrawMoney",
  "deleteAccount",
  "getCharacterRole",
  "setCharacterRole",
  "playerHasPermission",
  "setShared",
  "createInvoice",
];

export interface OxCorePresetOptions {
  /** Extra player method names to expose beyond DEFAULT_PLAYER_METHODS (e.g. a custom OxPlayer method your fork adds). */
  extraPlayerMethods?: string[];
  extraVehicleMethods?: string[];
  extraAccountMethods?: string[];
}

const playerMethodNames = new Set(DEFAULT_PLAYER_METHODS);
const vehicleMethodNames = new Set(DEFAULT_VEHICLE_METHODS);
const accountMethodNames = new Set(DEFAULT_ACCOUNT_METHODS);

const players = new Map<string, Record<string, unknown>>();
const playerMethodImpls = new Map<string, MethodMap>();
const vehicles = new Map<string, Record<string, unknown>>();
const vehicleMethodImpls = new Map<string, MethodMap>();
const accounts = new Map<number, Record<string, unknown>>();
const accountMethodImpls = new Map<number, MethodMap>();

function callsDict(names: Set<string>): () => Record<string, true> {
  return () => Object.fromEntries([...names].map((name) => [name, true as const]));
}

function findWhere<T extends Record<string, unknown>>(
  map: Map<unknown, T>,
  filter: Record<string, unknown>,
): T | undefined {
  for (const value of map.values()) {
    if (Object.entries(filter).every(([key, expected]) => value[key] === expected)) return value;
  }
  return undefined;
}

/**
 * Registers `exports.ox_core`'s read/call surface. Call once, before
 * `@overextended/ox_core/*` is imported — see the module doc comment above.
 * Safe to call again (e.g. from a per-test `beforeEach`) to pick up options
 * changes; it doesn't clear registered players/vehicles/accounts, use
 * `resetOxCorePreset()` for that.
 */
export function installOxCorePreset(options: OxCorePresetOptions = {}): void {
  for (const name of options.extraPlayerMethods ?? []) playerMethodNames.add(name);
  for (const name of options.extraVehicleMethods ?? []) vehicleMethodNames.add(name);
  for (const name of options.extraAccountMethods ?? []) accountMethodNames.add(name);

  mockExport("ox_core", "GetPlayerCalls", callsDict(playerMethodNames));
  mockExport("ox_core", "GetVehicleCalls", callsDict(vehicleMethodNames));
  mockExport("ox_core", "GetAccountCalls", callsDict(accountMethodNames));

  mockExport("ox_core", "CallPlayer", (source: number | string, method: string, ...args: unknown[]) =>
    playerMethodImpls.get(normalizePlayerId(source))?.[method]?.(...args),
  );
  mockExport("ox_core", "CallVehicle", (vin: string, method: string, ...args: unknown[]) =>
    vehicleMethodImpls.get(vin)?.[method]?.(...args),
  );
  mockExport("ox_core", "CallAccount", (accountId: number, method: string, ...args: unknown[]) =>
    accountMethodImpls.get(accountId)?.[method]?.(...args),
  );

  mockExport("ox_core", "GetPlayer", (source: number | string) => players.get(normalizePlayerId(source)));
  mockExport("ox_core", "GetPlayerFromUserId", (userId: number) => findWhere(players, { userId }));
  mockExport("ox_core", "GetPlayerFromCharId", (charId: number) => findWhere(players, { charId }));
  mockExport("ox_core", "GetPlayerFromFilter", (filter: Record<string, unknown>) => findWhere(players, filter));
  mockExport("ox_core", "GetPlayers", () => Object.fromEntries(players.entries()));

  mockExport("ox_core", "GetVehicleFromEntity", (entity: number) => findWhere(vehicles, { entity }));
  mockExport("ox_core", "GetVehicleFromNetId", (netId: number) => findWhere(vehicles, { netId }));
  mockExport("ox_core", "GetVehicleFromVin", (vin: string) => vehicles.get(vin));
  mockExport("ox_core", "GetVehicleFromFilter", (filter: Record<string, unknown>) => findWhere(vehicles, filter));
  mockExport("ox_core", "GetVehicles", () => Object.fromEntries(vehicles.entries()));

  mockExport("ox_core", "GetAccount", (accountId: number) => accounts.get(accountId));
  mockExport("ox_core", "GetCharacterAccount", (charId: number) => findWhere(accounts, { owner: charId }));
  mockExport("ox_core", "GetGroupAccount", (group: string) => findWhere(accounts, { group }));
}

/**
 * Registers a fake OxPlayer: `data` backs the plain fields (`userId`,
 * `charId`, `stateId`, `username`, `identifier`, `ped`, ...) and `methods`
 * backs whatever `player.<method>(...)` calls your code under test makes —
 * only methods you supply here will do anything (calling an unconfigured
 * one returns `undefined`, matching a real OxPlayer method nobody stubbed).
 */
export function mockOxCorePlayer(
  source: number | string,
  data: Record<string, unknown> = {},
  methods: MethodMap = {},
): void {
  const id = normalizePlayerId(source);
  players.set(id, { source, ...data });
  playerMethodImpls.set(id, { ...playerMethodImpls.get(id), ...methods });
}

/** Registers a fake OxVehicle, keyed by VIN (matching `CallVehicle(vin, ...)`). */
export function mockOxCoreVehicle(vin: string, data: Record<string, unknown> = {}, methods: MethodMap = {}): void {
  vehicles.set(vin, { vin, ...data });
  vehicleMethodImpls.set(vin, { ...vehicleMethodImpls.get(vin), ...methods });
}

/** Registers a fake OxAccount. */
export function mockOxCoreAccount(
  accountId: number,
  data: Record<string, unknown> = {},
  methods: MethodMap = {},
): void {
  accounts.set(accountId, { accountId, ...data });
  accountMethodImpls.set(accountId, { ...accountMethodImpls.get(accountId), ...methods });
}

/** Sugar for `GlobalState.set('group.'+name, data)`, matching ox_core's real `GetGroup()` implementation. */
export function mockOxCoreGroup(name: string, data: unknown): void {
  GlobalState.set(`group.${name}`, data);
}

/** Forgets every registered player/vehicle/account. Doesn't remove the exports installed by `installOxCorePreset` — call that again if needed. */
export function resetOxCorePreset(): void {
  players.clear();
  playerMethodImpls.clear();
  vehicles.clear();
  vehicleMethodImpls.clear();
  accounts.clear();
  accountMethodImpls.clear();
}
