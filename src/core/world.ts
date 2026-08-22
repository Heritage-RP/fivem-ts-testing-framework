import { isNativeInstalled, mockNative } from "./nativeRegistry";
import { normalizePlayerId } from "./playerId";

/**
 * Gives the entity-manipulation natives (coords, heading, health, model,
 * creation/deletion, network id mapping) *stateful* behavior instead of a
 * fixed default: `SetEntityCoords` followed by `GetEntityCoords` on the
 * same handle round-trips, `CreatePed`/`CreateVehicle`/`CreateObject`
 * allocate a fresh handle with real state behind it, `DoesEntityExist`
 * reflects what's actually been created/deleted, and so on.
 *
 * This is a single shared in-process "world" — the same handle space is
 * used regardless of which environment (`client`/`server`) is mocked,
 * consistent with events.ts's single shared pub/sub bus: there's only one
 * side running in a test, so client and server code can address the same
 * entities by the same handles.
 */
export interface EntityState {
  coords: [number, number, number];
  heading: number;
  health: number;
  maxHealth: number;
  model: number;
}

function defaultEntityState(): EntityState {
  return { coords: [0, 0, 0], heading: 0, health: 200, maxHealth: 200, model: 0 };
}

let nextHandle = 1;
let nextNetId = 1;
const entities = new Map<number, EntityState>();
const netIdByHandle = new Map<number, number>();
const handleByNetId = new Map<number, number>();
const pedByPlayer = new Map<string, number>();

function allocateHandle(overrides: Partial<EntityState>): number {
  const handle = nextHandle++;
  entities.set(handle, { ...defaultEntityState(), ...overrides });

  const netId = nextNetId++;
  netIdByHandle.set(handle, netId);
  handleByNetId.set(netId, handle);

  return handle;
}

function removeHandle(handle: number): void {
  entities.delete(handle);
  const netId = netIdByHandle.get(handle);
  if (netId !== undefined) {
    handleByNetId.delete(netId);
    netIdByHandle.delete(handle);
  }
  for (const [playerId, ped] of pedByPlayer) {
    if (ped === handle) pedByPlayer.delete(playerId);
  }
}

/** Creates a new entity handle with the given (or default) state and returns it. */
export function spawnEntity(overrides: Partial<EntityState> = {}): number {
  return allocateHandle(overrides);
}

/** Forces a specific handle to exist with the given state, creating or updating it. Useful when a test needs a known handle number. */
export function mockEntity(handle: number, overrides: Partial<EntityState> = {}): number {
  const existing = entities.get(handle);
  entities.set(handle, { ...(existing ?? defaultEntityState()), ...overrides });
  if (!netIdByHandle.has(handle)) {
    const netId = nextNetId++;
    netIdByHandle.set(handle, netId);
    handleByNetId.set(netId, handle);
  }
  return handle;
}

/** Spawns a ped and registers it as the given player's ped, so `GetPlayerPed(playerId)` (and, for the local player, `PlayerPedId()`) return it. */
export function spawnPlayerPed(playerId: number | string, overrides: Partial<EntityState> = {}): number {
  const handle = spawnEntity(overrides);
  pedByPlayer.set(normalizePlayerId(playerId), handle);
  return handle;
}

/** Reads back an entity's current mocked state (a copy — mutate via the natives or `mockEntity`, not this). */
export function getEntityState(handle: number): Readonly<EntityState> | undefined {
  const state = entities.get(handle);
  return state ? { ...state, coords: [...state.coords] } : undefined;
}

export function resetWorld(): void {
  entities.clear();
  netIdByHandle.clear();
  handleByNetId.clear();
  pedByPlayer.clear();
  nextHandle = 1;
  nextNetId = 1;
}

function toModelNumber(modelHash: number | string): number {
  return typeof modelHash === "number" ? modelHash : 0;
}

const WORLD_NATIVES: Record<string, (...args: any[]) => unknown> = {
  GetEntityCoords: (entity: number) => [...(entities.get(entity)?.coords ?? [0, 0, 0])],
  SetEntityCoords: (entity: number, x: number, y: number, z: number) => {
    const state = entities.get(entity);
    if (state) state.coords = [x, y, z];
  },
  SetEntityCoordsNoOffset: (entity: number, x: number, y: number, z: number) => {
    const state = entities.get(entity);
    if (state) state.coords = [x, y, z];
  },
  GetEntityHeading: (entity: number) => entities.get(entity)?.heading ?? 0,
  SetEntityHeading: (entity: number, heading: number) => {
    const state = entities.get(entity);
    if (state) state.heading = heading;
  },
  GetEntityHealth: (entity: number) => entities.get(entity)?.health ?? 0,
  SetEntityHealth: (entity: number, health: number) => {
    const state = entities.get(entity);
    if (state) state.health = health;
  },
  GetEntityMaxHealth: (entity: number) => entities.get(entity)?.maxHealth ?? 0,
  SetEntityMaxHealth: (entity: number, value: number) => {
    const state = entities.get(entity);
    if (state) state.maxHealth = value;
  },
  GetEntityModel: (entity: number) => entities.get(entity)?.model ?? 0,
  DoesEntityExist: (entity: number) => entities.has(entity),
  DeleteEntity: (entity: number) => removeHandle(entity),
  DeleteObject: (entity: number) => removeHandle(entity),
  DeleteVehicle: (entity: number) => removeHandle(entity),
  DeletePed: (entity: number) => removeHandle(entity),
  CreatePed: (_pedType: number, modelHash: number | string, x: number, y: number, z: number, heading: number) =>
    spawnEntity({ coords: [x, y, z], heading, model: toModelNumber(modelHash) }),
  CreateVehicle: (modelHash: number | string, x: number, y: number, z: number, heading: number) =>
    spawnEntity({ coords: [x, y, z], heading, model: toModelNumber(modelHash) }),
  CreateObject: (modelHash: number | string, x: number, y: number, z: number) =>
    spawnEntity({ coords: [x, y, z], model: toModelNumber(modelHash) }),
  GetPlayerPed: (playerId: number | string) => pedByPlayer.get(normalizePlayerId(playerId)) ?? 0,
  PlayerPedId: () => {
    const playerId = (globalThis as { PlayerId?: () => number | string }).PlayerId?.();
    return (playerId !== undefined ? pedByPlayer.get(normalizePlayerId(playerId)) : undefined) ?? 0;
  },
  NetworkGetNetworkIdFromEntity: (entity: number) => netIdByHandle.get(entity) ?? 0,
  NetworkGetEntityFromNetworkId: (netId: number) => handleByNetId.get(netId) ?? 0,
};

/**
 * Wires the natives above to the state above. Only overrides a native if
 * `installNatives` already installed it for the current environment (e.g.
 * `SetEntityHealth` doesn't exist server-side), so this never adds a native
 * outside what the mocked environment actually declares.
 */
export function installWorldNatives(): void {
  for (const [name, implementation] of Object.entries(WORLD_NATIVES)) {
    if (isNativeInstalled(name)) {
      mockNative(name).mockImplementation(implementation);
    }
  }
}
