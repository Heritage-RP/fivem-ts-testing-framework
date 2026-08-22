/// <reference types="@citizenfx/server" />

/**
 * Server-side half of a client -> server -> client round trip: a client
 * asks to be teleported, the server moves their ped and acknowledges it.
 * See examples/teleport.client.ts and examples/teleport-roundtrip.test.ts.
 */
export function registerTeleportHandler(): void {
  RegisterNetEvent("teleport:request");
  on("teleport:request", (x: number, y: number, z: number) => {
    const ped = GetPlayerPed(String(source));
    SetEntityCoords(ped, x, y, z, false, false, false, false);
    TriggerClientEvent("teleport:ack", source, x, y, z);
  });
}
