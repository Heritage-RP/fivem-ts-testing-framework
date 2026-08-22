/// <reference types="@citizenfx/client" />

/**
 * Client-side half of a client -> server -> client round trip. See
 * examples/teleport.server.ts and examples/teleport-roundtrip.test.ts.
 */
export function registerTeleportRequest(): void {
  RegisterNetEvent("teleport:ack");
  on("teleport:ack", (x: number, y: number, z: number) => {
    TriggerEvent("teleport:client-received", x, y, z);
  });
}

export function requestTeleport(x: number, y: number, z: number): void {
  TriggerServerEvent("teleport:request", x, y, z);
}
