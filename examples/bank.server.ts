/// <reference types="@citizenfx/server" />

/**
 * A tiny example FiveM server-side resource script: it handles a networked
 * event from a client, reads/writes state through Entity/Player state bags,
 * and exposes/consumes exports — the three most common things a server
 * script under test needs mocked. See examples/bank.server.test.ts.
 */
export function registerBank(): void {
  RegisterNetEvent("bank:withdraw");
  on("bank:withdraw", (amount: number) => {
    const player = Player(source);
    const balance = (player.state.balance as number | undefined) ?? 0;

    if (amount > balance) {
      TriggerClientEvent("bank:notify", source, "Insufficient funds");
      return;
    }

    player.state.set("balance", balance - amount, true);
    TriggerClientEvent("bank:notify", source, `Withdrew $${amount}`);
  });

  // `globalThis.exports(...)` rather than bare `exports(...)`: test runners
  // built on vite-node (which includes Vitest) wrap every module in a
  // Node-style `(exports, require, module, ...) => {...}` function for CJS
  // interop, so a bare `exports` reference inside any file Vitest loads
  // resolves to that module's own local export object, not the FiveM
  // global. See "Known limitations" in the README.
  globalThis.exports("getBalance", (playerSrc: number) => {
    return (Player(playerSrc).state.balance as number | undefined) ?? 0;
  });
}
