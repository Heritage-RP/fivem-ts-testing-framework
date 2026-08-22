import { afterEach, describe, expect, it } from "vitest";
import {
  setupFiveM,
  teardownFiveM,
  resetFiveM,
  spawnEntity,
  mockEntity,
  spawnPlayerPed,
  getEntityState,
  mockNative,
} from "../src/index";

describe("world (stateful entity natives)", () => {
  afterEach(() => {
    teardownFiveM();
  });

  it("SetEntityCoords -> GetEntityCoords round-trips on the same handle", () => {
    setupFiveM({ environment: "client" });
    const ped = spawnEntity();

    (globalThis as any).SetEntityCoords(ped, 100, 200, 30, false, false, false, false);

    expect((globalThis as any).GetEntityCoords(ped, true)).toEqual([100, 200, 30]);
    expect(getEntityState(ped)?.coords).toEqual([100, 200, 30]);
  });

  it("heading, health and max health round-trip independently per handle", () => {
    setupFiveM({ environment: "client" });
    const a = spawnEntity();
    const b = spawnEntity();

    (globalThis as any).SetEntityHeading(a, 90);
    (globalThis as any).SetEntityHealth(a, 150);
    (globalThis as any).SetEntityMaxHealth(a, 250);

    expect((globalThis as any).GetEntityHeading(a)).toBe(90);
    expect((globalThis as any).GetEntityHealth(a)).toBe(150);
    expect((globalThis as any).GetEntityMaxHealth(a)).toBe(250);

    expect((globalThis as any).GetEntityHeading(b)).toBe(0);
    expect((globalThis as any).GetEntityHealth(b)).toBe(200);
  });

  it("DoesEntityExist/DeleteEntity reflect creation and deletion", () => {
    setupFiveM({ environment: "client" });
    const obj = spawnEntity();

    expect((globalThis as any).DoesEntityExist(obj)).toBe(true);

    (globalThis as any).DeleteEntity(obj);

    expect((globalThis as any).DoesEntityExist(obj)).toBe(false);
    expect(getEntityState(obj)).toBeUndefined();
  });

  it("CreatePed/CreateVehicle/CreateObject allocate real, distinct handles", () => {
    setupFiveM({ environment: "client" });

    const ped = (globalThis as any).CreatePed(4, 1, 10, 20, 30, 0, false, false);
    const vehicle = (globalThis as any).CreateVehicle(1, 40, 50, 60, 90, false, false);

    expect(ped).not.toBe(vehicle);
    expect(getEntityState(ped)?.coords).toEqual([10, 20, 30]);
    expect(getEntityState(vehicle)?.coords).toEqual([40, 50, 60]);
    expect(getEntityState(vehicle)?.heading).toBe(90);
  });

  it("spawnPlayerPed wires GetPlayerPed and PlayerPedId to a real handle", () => {
    setupFiveM({ environment: "client" });
    mockNative("PlayerId").mockReturnValue(1);

    const ped = spawnPlayerPed(1);

    expect((globalThis as any).GetPlayerPed(1)).toBe(ped);
    expect((globalThis as any).PlayerPedId()).toBe(ped);
  });

  it("mockEntity forces a known handle to exist with given state", () => {
    setupFiveM({ environment: "client" });

    mockEntity(999, { coords: [1, 2, 3] });

    expect((globalThis as any).DoesEntityExist(999)).toBe(true);
    expect((globalThis as any).GetEntityCoords(999, true)).toEqual([1, 2, 3]);
  });

  it("network id mapping round-trips both directions", () => {
    setupFiveM({ environment: "client" });
    const entity = spawnEntity();

    const netId = (globalThis as any).NetworkGetNetworkIdFromEntity(entity);

    expect((globalThis as any).NetworkGetEntityFromNetworkId(netId)).toBe(entity);
  });

  it("only wires natives that exist for the mocked environment (SetEntityHealth is client-only)", () => {
    setupFiveM({ environment: "server" });
    const entity = spawnEntity();

    // SetEntityCoords exists server-side and should still be stateful.
    (globalThis as any).SetEntityCoords(entity, 5, 5, 5, false, false, false, false);
    expect((globalThis as any).GetEntityCoords(entity)).toEqual([5, 5, 5]);

    // SetEntityHealth isn't a server native at all, so it shouldn't have been installed.
    expect((globalThis as any).SetEntityHealth).toBeUndefined();
  });

  it("resetFiveM clears world state between tests in the same file", () => {
    setupFiveM({ environment: "client" });
    const entity = spawnEntity();
    (globalThis as any).SetEntityCoords(entity, 1, 1, 1, false, false, false, false);

    resetFiveM();

    expect(getEntityState(entity)).toBeUndefined();
  });
});
