# fivem-ts-testing-framework

A testing framework for FiveM TypeScript resources: it mocks every native
function (and the surrounding runtime: events, state bags, threads, exports)
so you can unit-test your client/server script logic with [Vitest](https://vitest.dev),
without a running FiveM server.

Native coverage is generated straight from the `@citizenfx/client` /
`@citizenfx/server` type packages, so it tracks whatever native set is
declared there (currently ~9.9k client natives, ~365 server natives) with a
type-correct default return value for each one (`false` for booleans, `0`
for numbers, `''` for strings, `[]`/tuples for out-param-style natives, ...).

## Install

```sh
npm install --save-dev fivem-ts-testing-framework vitest
```

## Usage

```ts
import { beforeEach, afterEach, describe, it, expect } from "vitest";
import { setupFiveM, teardownFiveM, mockNative } from "fivem-ts-testing-framework";
import { registerGreeter } from "./greeter.client";

describe("greeter.client", () => {
  beforeEach(() => setupFiveM({ environment: "client" }));
  afterEach(() => teardownFiveM());

  it("replies with both names", () => {
    mockNative("PlayerId").mockReturnValue(1);
    mockNative("GetPlayerName").mockReturnValue("Jeremy");

    registerGreeter();

    const ack = vi.fn();
    on("greeter:ack", ack);
    TriggerEvent("greeter:welcome", "Alex");

    expect(ack).toHaveBeenCalledWith("Jeremy says hi back to Alex");
  });
});
```

`registerGreeter` (in `examples/greeter.client.ts`) is a normal FiveM script —
it calls `RegisterNetEvent`, `on`, `GetPlayerName`, `TriggerServerEvent`, etc.
as bare globals, exactly like real client code. See `examples/` for the full
example.

### `setupFiveM({ environment })`

Installs every native for `"client"` or `"server"` onto `globalThis` as a
fresh [vitest mock function](https://vitest.dev/api/mock.html), plus the
hand-written mocks below. Call it in `beforeEach`.

### `mockNative(name)`

Returns the vitest mock backing a native, so you can use the normal mock API:

```ts
mockNative("DoesEntityExist").mockReturnValue(true);
mockNative("GetEntityCoords").mockReturnValue([1, 2, 3]);
expect(mockNative("SetEntityCoords")).toHaveBeenCalledWith(1, 2, 3, 100);
```

Works for any name, including ones outside the generated registry (a raw
`N_0x...` hash native, or one newer than the installed `@citizenfx` version).

### Events

`on` / `AddEventHandler` / `addEventListener` / `onNet` / `addNetEventListener`
and `TriggerEvent` / `emit` / `TriggerServerEvent` / `TriggerClientEvent` /
`emitNet` (and their latent variants) are backed by a single in-process
pub/sub bus keyed by event name. There's only one side running in a test, so
networked triggers dispatch to the same local handler table as `TriggerEvent`
— target player ids and bandwidth budgets are accepted (to match the real
signatures) but otherwise ignored. `source` is a plain settable global for
simulating a specific sender.

### State bags

`GlobalState`, `Entity(handle).state`, `Player(id).state`, `LocalPlayer.state`
and `NewStateBag(name)` all work — `bag.set('key', value)` and `bag.key` both
read/write the same store. `replicated` is accepted but has no effect.

### Threads

FiveM's real `CreateThread`/`Wait` rely on CitizenFX's fiber scheduler, which
Node has no equivalent of. This mock approximates it with real async/await:
`CreateThread`'s callback runs as a fire-and-forget async function, and
`Wait(ms)` returns a promise that resolves after the delay. Write the logic
you want to test as `async` functions.

`setTick`/`clearTick` register callbacks; call `advanceTick()` (exported by
this package) in a test to drive them manually instead of waiting on a real
frame loop.

### Exports

`exports('key', fn)` registers under the (mocked) `GetCurrentResourceName()`.
Use `mockExport(resourceName, key, fn)` to stub another resource's export
that your script under test calls via `exports.otherResource.key(...)`.

**Important:** inside code that Vitest loads (both your script under test and
your test file), reference it as `globalThis.exports(...)`, not bare
`exports(...)` — see [Known limitations](#known-limitations) below.

## Regenerating the native list

```sh
npm run generate:natives
```

Re-run this after bumping `@citizenfx/client`/`@citizenfx/server` to pick up
newly added natives. It parses `natives_universal.d.ts` / `natives_server.d.ts`
and writes `src/generated/{client,server}-natives.json`.

## Known limitations

- **`exports` must be referenced as `globalThis.exports(...)`, not bare
  `exports(...)`.** Vitest executes every module (your test file *and* the
  script under test) through `vite-node`, which wraps modules in a
  Node-style `(exports, require, module, __filename, __dirname) => {...}`
  function for CJS interop. That gives every module its own local `exports`
  binding, which shadows the FiveM global of the same name — a bare
  `exports(...)` call inside anything Vitest loads will hit that local
  object instead of this framework's mock. There's no config flag to turn
  this off; it's inherent to how vite-node executes modules. None of the
  ~10,000 actual natives collide with vite-node's wrapper parameter names
  (`exports`/`require`/`module`/`__filename`/`__dirname`), so this only
  affects `exports`. See `examples/bank.server.ts` for the workaround in
  context.
- **ESM only.** Vitest 4 is ESM-only and refuses to be `require()`d, and this
  package's mocks are built on `vitest`'s mock functions — so there's no CJS
  build.
- **Vitest only.** Native mocks are `vi.fn()` under the hood; there's no
  Jest/other-runner support.
- **`CreateThread`/`Wait` are approximated with async/await**, not true
  fiber-based blocking — see [Threads](#threads) above.
- Coverage is exactly what the installed `@citizenfx/*` version declares. A
  brand-new native (or one only reachable by raw hash) can still be mocked
  manually via `mockNative("N_0x...")`.
