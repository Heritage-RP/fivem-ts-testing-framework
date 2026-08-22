import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupFiveM, teardownFiveM, spawnPlayerPed, getEntityState } from "../src/index";
import { registerTeleportHandler } from "./teleport.server";
import { registerTeleportRequest, requestTeleport } from "./teleport.client";

/**
 * Demonstrates testing client -> server -> client logic in one test.
 *
 * This framework mocks a *single* in-process pub/sub bus for events (see
 * README "Events"): there's only one side running in a test, so
 * TriggerServerEvent/TriggerClientEvent dispatch to the same local handler
 * table as TriggerEvent. That's exactly what lets a test register both the
 * client's and the server's real handlers and observe a full round trip
 * within one process — it's not simulating two separate FiveM processes
 * talking over the network, just letting both sides' handler logic run
 * against a shared bus and a shared entity/world state.
 *
 * The natives involved here (RegisterNetEvent, on, TriggerServerEvent,
 * TriggerClientEvent, GetPlayerPed, SetEntityCoords) all exist on both
 * client and server, so a single `environment: "server"` setup is enough.
 */
describe("teleport round trip (client -> server -> client)", () => {
  beforeEach(() => {
    setupFiveM({ environment: "server" });
  });

  afterEach(() => {
    teardownFiveM();
  });

  it("moves the player's ped on the server and acknowledges back to the client", () => {
    const ped = spawnPlayerPed(1);
    (globalThis as any).source = 1;

    registerTeleportHandler();
    registerTeleportRequest();

    const clientReceived = vi.fn();
    (globalThis as any).on("teleport:client-received", clientReceived);

    requestTeleport(100, 200, 30);

    expect(getEntityState(ped)?.coords).toEqual([100, 200, 30]);
    expect(clientReceived).toHaveBeenCalledWith(100, 200, 30);
  });
});
