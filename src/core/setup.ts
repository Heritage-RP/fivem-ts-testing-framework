import { installNatives, resetNativeCalls, uninstallNatives, type Environment } from "./nativeRegistry";
import * as events from "./events";
import * as stateBag from "./stateBag";
import * as threads from "./threads";
import { createExportsGlobal, resetExports } from "./exports";
import { Citizen, resetCitizen } from "./citizen";
import { installWorldNatives, resetWorld } from "./world";
import { installTimeNatives, resetTime } from "./time";

export interface SetupOptions {
  /** Which side of a FiveM resource this test is exercising. Controls, among other things, what `IsDuplicityVersion()` returns. */
  environment: Environment;
}

let installedGlobalNames: string[] = [];
let sourceInstalled = false;

function installGlobal(name: string, value: unknown): void {
  (globalThis as Record<string, unknown>)[name] = value;
  installedGlobalNames.push(name);
}

/**
 * Installs every FiveM native for the given environment plus the
 * hand-written mocks (events, state bags, threads, exports, Citizen) onto
 * globalThis. Call this once per test, typically in `beforeEach`.
 */
export function setupFiveM(options: SetupOptions): void {
  installNatives(options.environment);

  installGlobal("on", events.on);
  installGlobal("AddEventHandler", events.AddEventHandler);
  installGlobal("addEventListener", events.addEventListener);
  installGlobal("addRawEventListener", events.addRawEventListener);
  installGlobal("addNetEventListener", events.addNetEventListener);
  installGlobal("onNet", events.onNet);
  installGlobal("removeEventListener", events.removeEventListener);
  installGlobal("RegisterNetEvent", events.RegisterNetEvent);
  installGlobal("emit", events.emit);
  installGlobal("TriggerEvent", events.TriggerEvent);
  installGlobal("emitNet", events.emitNet);
  installGlobal("TriggerServerEvent", events.TriggerServerEvent);
  installGlobal("TriggerClientEvent", events.TriggerClientEvent);
  installGlobal("TriggerLatentServerEvent", events.TriggerLatentServerEvent);
  installGlobal("TriggerLatentClientEvent", events.TriggerLatentClientEvent);
  installGlobal("setMaxEventListeners", events.setMaxEventListeners);
  installGlobal("setMaxRawEventListeners", events.setMaxRawEventListeners);

  Object.defineProperty(globalThis, "source", {
    configurable: true,
    enumerable: true,
    get: events.getSource,
    set: events.setSource,
  });
  sourceInstalled = true;

  installGlobal("GlobalState", stateBag.GlobalState);
  installGlobal("LocalPlayer", stateBag.LocalPlayer);
  installGlobal("NewStateBag", stateBag.NewStateBag);
  installGlobal("Entity", stateBag.Entity);
  installGlobal("Player", stateBag.Player);

  installGlobal("CreateThread", threads.CreateThread);
  installGlobal("Wait", threads.Wait);
  installGlobal("setTick", threads.setTick);
  installGlobal("clearTick", threads.clearTick);

  installGlobal("exports", createExportsGlobal());
  installGlobal("Citizen", Citizen);

  installWorldNatives();
  installTimeNatives();
}

/** Clears call history and mock state without removing the installed globals. Call between tests within the same file. */
export function resetFiveM(): void {
  resetNativeCalls();
  events.resetEvents();
  stateBag.resetStateBags();
  threads.resetThreads();
  resetExports();
  resetCitizen();
  resetWorld();
  resetTime();
}

/** Removes every global `setupFiveM` installed. Call in `afterEach`/`afterAll` if you need a fully clean globalThis. */
export function teardownFiveM(): void {
  uninstallNatives();

  if (sourceInstalled) {
    delete (globalThis as Record<string, unknown>).source;
    sourceInstalled = false;
  }
  for (const name of installedGlobalNames) {
    delete (globalThis as Record<string, unknown>)[name];
  }
  installedGlobalNames = [];

  resetFiveM();
}
