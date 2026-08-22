/// <reference types="@citizenfx/client" />

/**
 * A tiny example client resource with a cooldown-gated command — the kind
 * of duration-based logic that needs real time control to test. See
 * examples/cooldown.client.test.ts.
 */
const COOLDOWN_MS = 30_000;
const lastUsed = new Map<number, number>();

export function registerHealCommand(): void {
  RegisterNetEvent("heal:use");
  on("heal:use", () => {
    const ped = PlayerPedId();
    const now = GetGameTimer();
    const last = lastUsed.get(ped) ?? -Infinity;
    const remaining = COOLDOWN_MS - (now - last);

    if (remaining > 0) {
      TriggerEvent("heal:denied", remaining);
      return;
    }

    lastUsed.set(ped, now);
    SetEntityHealth(ped, GetEntityMaxHealth(ped));
    TriggerEvent("heal:used");
  });
}
