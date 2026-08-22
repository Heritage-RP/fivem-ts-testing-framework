/**
 * Mocks FiveM state bags: plain key/value stores readable either as
 * `bag.someKey` or `bag.set('someKey', value, replicated)`, backing
 * `GlobalState`, `Entity(handle).state`, `Player(id).state`, `LocalPlayer.state`
 * and `NewStateBag(name)`.
 *
 * `replicated` is accepted (to match the real signature) but has no effect —
 * there's no second machine to replicate to in a test.
 */
import { normalizePlayerId } from "./playerId";

export interface StateBag {
  [key: string]: unknown;
  set(key: string, value: unknown, replicated?: boolean): void;
}

export interface EntityHandle {
  state: StateBag;
}

function createStateBag(): { bag: StateBag; store: Map<string, unknown> } {
  const store = new Map<string, unknown>();

  const target: Pick<StateBag, "set"> = {
    set(key, value) {
      store.set(key, value);
    },
  };

  const bag = new Proxy(target, {
    get(obj, prop, receiver) {
      if (prop === "set") return Reflect.get(obj, prop, receiver);
      if (typeof prop === "string") return store.get(prop);
      return undefined;
    },
    set(_obj, prop, value) {
      if (typeof prop === "string") store.set(prop, value);
      return true;
    },
    has(_obj, prop) {
      return typeof prop === "string" && store.has(prop);
    },
  }) as StateBag;

  return { bag, store };
}

const namedStateBags = new Map<string, StateBag>();
const entityStates = new Map<number, StateBag>();
const playerStates = new Map<string, StateBag>();

// GlobalState and LocalPlayer are exported by reference, so on reset we clear
// their backing store in place rather than swapping in a new bag.
const globalState = createStateBag();
const localPlayerState = createStateBag();

export const GlobalState: StateBag = globalState.bag;
export const LocalPlayer: EntityHandle = { state: localPlayerState.bag };

export function NewStateBag(name: string): StateBag {
  if (!namedStateBags.has(name)) namedStateBags.set(name, createStateBag().bag);
  return namedStateBags.get(name)!;
}

export function Entity(entity: number): EntityHandle {
  if (!entityStates.has(entity)) entityStates.set(entity, createStateBag().bag);
  return { state: entityStates.get(entity)! };
}

export function Player(source: number | string): EntityHandle {
  const id = normalizePlayerId(source);
  if (!playerStates.has(id)) playerStates.set(id, createStateBag().bag);
  return { state: playerStates.get(id)! };
}

/** Clears every state bag's contents (including GlobalState/LocalPlayer) and forgets named/entity/player bags. */
export function resetStateBags(): void {
  globalState.store.clear();
  localPlayerState.store.clear();
  namedStateBags.clear();
  entityStates.clear();
  playerStates.clear();
}
