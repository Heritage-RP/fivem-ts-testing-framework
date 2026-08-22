/// <reference types="@citizenfx/server" />
import { GetPlayer } from "@overextended/ox_core/server";

/**
 * A tiny example server resource that depends on the real
 * `@overextended/ox_core` npm package. See police-command.server.test.ts —
 * it's tested with no ox_core resource, database, or FiveM server running,
 * using `fivem-ts-testing-framework/ox_core`'s preset.
 */
export function registerPoliceCommand(): void {
  RegisterNetEvent("command:arrest");
  on("command:arrest", (targetId: number) => {
    const player = GetPlayer(source);

    if (!player || player.getGroup("police") <= 0) {
      TriggerClientEvent("chat:addMessage", source, "You are not authorized to do this.");
      return;
    }

    TriggerClientEvent("chat:addMessage", source, `Arrested player ${targetId}.`);
  });
}
