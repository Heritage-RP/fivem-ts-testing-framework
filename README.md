# fivem-ts-testing-framework

A testing framework for FiveM TypeScript resources: it mocks every native
function (and the surrounding runtime: events, state bags, entities, threads,
exports) so you can unit-test your client/server script logic with
[Vitest](https://vitest.dev), without a running FiveM server.

Native coverage is generated straight from the `@citizenfx/client` /
`@citizenfx/server` type packages, so it tracks whatever native set is
declared there (currently ~9.9k client natives, ~365 server natives) with a
type-correct default return value for each one (`false` for booleans, `0`
for numbers, `''` for strings, `[]`/tuples for out-param-style natives, ...).
A curated set of entity-manipulation natives (coords, health, heading,
creation) are given real stateful behavior on top of that — see
[World](#world-stateful-entities) below.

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
as bare globals, exactly like real client code. See `examples/` for more,
including a full client→server→client round trip
(`examples/teleport-roundtrip.test.ts`).

### `setupFiveM({ environment })`

Installs every native for `"client"` or `"server"` onto `globalThis` as a
fresh [vitest mock function](https://vitest.dev/api/mock.html), plus the
hand-written mocks below. Call it in `beforeEach` — unless something you
import touches a native at module-evaluation time, see
[Top-level native calls in dependencies](#top-level-native-calls-in-dependencies)
below.

### `mockNative(name)`

Returns the vitest mock backing a native, so you can use the normal mock API:

```ts
mockNative("DoesEntityExist").mockReturnValue(true);
expect(mockNative("SetEntityCoords")).toHaveBeenCalledWith(1, 2, 3, 100);
```

Works for any name, including ones outside the generated registry (a raw
`N_0x...` hash native, or one newer than the installed `@citizenfx` version).
Note that natives covered by [World](#world-stateful-entities) already have
real behavior — overriding them with `mockNative` works the same way it does
for any other native, it just replaces that behavior.

### Events

`on` / `AddEventHandler` / `addEventListener` / `onNet` / `addNetEventListener`
and `TriggerEvent` / `emit` / `TriggerServerEvent` / `TriggerClientEvent` /
`emitNet` (and their latent variants) are backed by a single in-process
pub/sub bus keyed by event name. There's only one side running in a test, so
networked triggers dispatch to the same local handler table as `TriggerEvent`
— target player ids and bandwidth budgets are accepted (to match the real
signatures) but otherwise ignored (a handler registered with `on` never
receives its own target id as an argument, matching real client-side
behavior). `source` is a plain settable global for simulating a specific
sender.

Because both "sides" share one bus and one [World](#world-stateful-entities),
a single test can register a client script's handlers *and* a server
script's handlers and observe a full round trip — see
`examples/teleport-roundtrip.test.ts` for a worked example (client requests
a teleport → server validates and moves the ped → server acks → client
reacts). This isn't simulating two separate FiveM processes talking over the
network, just letting both sides' real handler logic run against shared
state in one process.

### State bags

`GlobalState`, `Entity(handle).state`, `Player(source).state`,
`LocalPlayer.state` and `NewStateBag(name)` all work — `bag.set('key', value)`
and `bag.key` both read/write the same store. `replicated` is accepted but
has no effect. `Player(source)` normalizes `source` (`1` and `"1"` resolve
to the same bag) — see [World](#world-stateful-entities) for why that matters.

### World (stateful entities)

Unlike the rest of the generated natives (which return a fixed default),
these have real, stateful behavior backed by an in-memory "world":

- `GetEntityCoords`/`SetEntityCoords`/`SetEntityCoordsNoOffset`
- `GetEntityHeading`/`SetEntityHeading`
- `GetEntityHealth`/`SetEntityHealth`, `GetEntityMaxHealth`/`SetEntityMaxHealth`
- `GetEntityModel`
- `DoesEntityExist`, `DeleteEntity`/`DeleteObject`/`DeleteVehicle`/`DeletePed`
- `CreatePed`/`CreateVehicle`/`CreateObject` (allocate a real, fresh handle)
- `GetPlayerPed`/`PlayerPedId`
- `NetworkGetNetworkIdFromEntity`/`NetworkGetEntityFromNetworkId`

```ts
import { setupFiveM, spawnPlayerPed, getEntityState } from "fivem-ts-testing-framework";

setupFiveM({ environment: "server" });
const ped = spawnPlayerPed(1); // GetPlayerPed(1) / PlayerPedId() now return this handle

SetEntityCoords(ped, 100, 200, 30, false, false, false, false);
GetEntityCoords(ped); // [100, 200, 30]
getEntityState(ped).health; // 200 (default)
```

`spawnEntity(overrides?)` creates a handle with no player attached (for a
vehicle, ped, or object your test needs but that isn't "the player").
`mockEntity(handle, overrides?)` forces a *specific* handle number to exist,
for when a test fixture needs a known id. A native here is only wired up if
`setupFiveM` actually installed it for the current environment — e.g.
`SetEntityHealth` doesn't exist server-side in real FiveM, so it won't exist
in a `{ environment: "server" }` test either.

Player/source ids are normalized (`spawnPlayerPed(1)` and `GetPlayerPed("1")`
refer to the same ped) for the same reason `Player(source)` does — FiveM
code passes player ids as both `number` and numeric `string` interchangeably
(see, e.g., ox_core's own `OxPlayer.source: number | string`).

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

### Top-level native calls in dependencies

`beforeEach(() => setupFiveM(...))` installs natives too late for anything
that touches a native or `exports` at *module-evaluation time* rather than
inside a function (a common pattern: caching `GetCurrentResourceName()` in a
top-level `const`, or a library that does `exports.someResource.X` as soon
as it's imported). ES module imports are evaluated *before any hook runs*,
so by the time `beforeEach` fires, an eagerly-evaluated dependency has
already thrown a `ReferenceError`.

Fix: install natives via Vitest's `setupFiles` instead, which runs before
your test file's own imports evaluate. This package ships ready-made
entries for that:

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["fivem-ts-testing-framework/setup-client"], // or /setup-server
  },
});
```

Each one calls `setupFiveM` synchronously at import time (so dependencies
see natives immediately) *and* wires `beforeEach`/`afterEach` to
reinstall/tear down for every individual test — you don't need your own
`setupFiveM`/`teardownFiveM` calls in a test file that uses this.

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
- **The world is a single shared handle space**, regardless of which
  environment is mocked — see [World](#world-stateful-entities). It's a
  simplification, same as the single shared event bus: there's only one
  side running in a test.
- Coverage is exactly what the installed `@citizenfx/*` version declares. A
  brand-new native (or one only reachable by raw hash) can still be mocked
  manually via `mockNative("N_0x...")`.
