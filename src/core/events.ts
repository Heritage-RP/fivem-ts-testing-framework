/**
 * Mocks FiveM's event system (`AddEventHandler`/`on`, `TriggerEvent`/`emit`,
 * and the "networked" event natives) as a single in-process, synchronous
 * pub/sub bus.
 *
 * Simplification: real FiveM has separate client and server processes
 * talking over the network. A test only ever runs one side at a time, so
 * `TriggerServerEvent`/`TriggerClientEvent`/`emitNet` (and their latent
 * variants) all dispatch to the *same* local handler registry as
 * `TriggerEvent`/`emit` — target player ids and bandwidth budgets are
 * accepted (to match the real signatures) but otherwise ignored. This
 * mirrors the common `RegisterNetEvent('foo'); on('foo', handler)` pattern,
 * where a networked event is ultimately delivered through the same handler
 * table as a local one.
 */

type EventHandler = (...args: any[]) => void;

const handlers = new Map<string, Set<EventHandler>>();
const registeredNetEvents = new Set<string>();

/** The player id a triggered server event appears to come from. Settable so tests can simulate a specific sender. */
let currentSource: number | string = 1;
export function getSource(): number | string {
  return currentSource;
}
export function setSource(value: number | string): void {
  currentSource = value;
}

function dispatch(eventName: string, args: unknown[]): void {
  const eventHandlers = handlers.get(eventName);
  if (!eventHandlers) return;
  for (const handler of [...eventHandlers]) {
    handler(...args);
  }
}

export function addEventListener(eventName: string, callback: EventHandler): void {
  if (!handlers.has(eventName)) handlers.set(eventName, new Set());
  handlers.get(eventName)!.add(callback);
}

export const on = addEventListener;
export const AddEventHandler = addEventListener;
export const addRawEventListener = addEventListener;
export const addNetEventListener = addEventListener;
export const onNet = addEventListener;

export function removeEventListener(eventName: string, callback: EventHandler): void {
  handlers.get(eventName)?.delete(callback);
}

export function RegisterNetEvent(eventName: string, _handler?: EventHandler): void {
  registeredNetEvents.add(eventName);
  if (_handler) addEventListener(eventName, _handler);
}

export function emit(eventName: string, ...args: unknown[]): void {
  dispatch(eventName, args);
}
export const TriggerEvent = emit;

export function emitNet(eventName: string, ...args: unknown[]): void {
  dispatch(eventName, args);
}

export function TriggerServerEvent(eventName: string, ...args: unknown[]): void {
  dispatch(eventName, args);
}

export function TriggerClientEvent(eventName: string, _target: number | string, ...args: unknown[]): void {
  dispatch(eventName, args);
}

export function TriggerLatentServerEvent(eventName: string, _bps: number, ...args: unknown[]): void {
  dispatch(eventName, args);
}

export function TriggerLatentClientEvent(
  eventName: string,
  _target: number | string,
  _bps: number,
  ...args: unknown[]
): void {
  dispatch(eventName, args);
}

export function setMaxEventListeners(_max: number): void {}
export function setMaxRawEventListeners(_max: number): void {}

/** Removes every registered event handler. Call between tests to avoid cross-test leakage. */
export function resetEvents(): void {
  handlers.clear();
  registeredNetEvents.clear();
  currentSource = 1;
}

/** True if `RegisterNetEvent` was called for this event name. Mostly useful for asserting your script registered what it needs. */
export function isNetEventRegistered(eventName: string): boolean {
  return registeredNetEvents.has(eventName);
}
