import { vi, type Mock } from "vitest";
import clientNatives from "../generated/client-natives.json";
import serverNatives from "../generated/server-natives.json";
import type { NativeDescriptor, NativeRegistry } from "../generated/types";
import { defaultValueFor } from "./nativeDefaults";

export type Environment = "client" | "server";

const REGISTRIES: Record<Environment, NativeRegistry> = {
  client: clientNatives as NativeRegistry,
  server: serverNatives as NativeRegistry,
};

/**
 * Natives whose "honest" default (derived purely from their declared return
 * type) isn't a useful out-of-the-box mock value. `IsDuplicityVersion` is
 * how FiveM scripts detect whether they're running on the client or the
 * server, so it needs to answer correctly for the environment being mocked.
 */
const CONTEXTUAL_DEFAULTS: Record<Environment, Record<string, unknown>> = {
  client: { IsDuplicityVersion: false },
  server: { IsDuplicityVersion: true },
};

const installedNatives = new Map<string, Mock>();

// Array/tuple defaults must be recomputed on every call rather than captured
// once: otherwise every call to, say, a mocked `GetEntityCoords` returns the
// *same* array instance, and one test mutating its result would leak into
// every other call and test.
function install(name: string, defaultValueFactory: () => unknown): Mock {
  const mockFn = vi.fn(defaultValueFactory);
  installedNatives.set(name, mockFn);
  (globalThis as Record<string, unknown>)[name] = mockFn;
  return mockFn;
}

/**
 * Installs every native known for the given environment (from the installed
 * @citizenfx/client or @citizenfx/server version, see devtools/generate-natives.ts)
 * onto globalThis as a fresh vitest mock function returning a type-correct
 * default value. Call this in `beforeEach` for a clean slate every test.
 */
export function installNatives(environment: Environment): void {
  const registry = REGISTRIES[environment];
  const overrides = CONTEXTUAL_DEFAULTS[environment];

  for (const [name, descriptor] of Object.entries(registry) as [string, NativeDescriptor][]) {
    if (name in overrides) {
      const value = overrides[name];
      install(name, () => value);
    } else {
      install(name, () => defaultValueFor(descriptor));
    }
  }
}

/** Clears call history (mock.calls, mock.results, ...) for every installed native, keeping their configured behavior. */
export function resetNativeCalls(): void {
  for (const mockFn of installedNatives.values()) {
    mockFn.mockClear();
  }
}

/** Removes every installed native mock from globalThis and forgets about them. */
export function uninstallNatives(): void {
  for (const name of installedNatives.keys()) {
    delete (globalThis as Record<string, unknown>)[name];
  }
  installedNatives.clear();
}

/**
 * Returns the vitest mock backing a native, so you can use the normal
 * mock API (`mockReturnValue`, `mockImplementation`, `toHaveBeenCalledWith`, ...).
 *
 * Works for any name, including ones outside the generated registry (e.g. a
 * raw `N_0x...` hash native, or a brand-new native `installNatives` doesn't
 * know about yet) — it will be created on demand and installed onto globalThis.
 */
export function mockNative(name: string): Mock {
  const existing = installedNatives.get(name);
  if (existing) return existing;
  return install(name, () => undefined);
}

export function isNativeInstalled(name: string): boolean {
  return installedNatives.has(name);
}
