/// <reference types="@citizenfx/client" />

/**
 * A tiny example FiveM client-side resource script, written exactly like
 * real client code: it calls natives and event functions as bare globals,
 * with no import from this framework anywhere in sight. See
 * examples/greeter.client.test.ts for how it's tested.
 */
export function registerGreeter(): void {
  RegisterNetEvent("greeter:welcome");
  on("greeter:welcome", (fromName: string) => {
    const myName = GetPlayerName(PlayerId());
    TriggerServerEvent("greeter:ack", `${myName} says hi back to ${fromName}`);
  });
}
