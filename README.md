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
[World](#world-stateful-entities) below. For SQL, [oxmysql](#oxmysql-real-database)
runs your queries against a real MariaDB instead of mocking results, and
[Time](#time) lets a test fast-forward through cooldowns and other
duration-based logic instead of actually waiting.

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
(`examples/teleport-roundtrip.test.ts`), a real integration with
`@overextended/ox_core` (`examples/ox-core-integration/`), a real
database integration with `@overextended/oxmysql`
(`examples/db-integration/`), and a cooldown-gated command tested with
fake timers (`examples/cooldown.client.ts`).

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

### Time

Cooldowns, status decay, "every N minutes" logic — anything that checks
elapsed time — can be simulated without actually waiting, using
[Vitest's built-in fake timers](https://vitest.dev/api/vi.html#vi-usefaketimers):

```ts
import { vi } from "vitest";
import { setupFiveM, advanceGameTime } from "fivem-ts-testing-framework";

setupFiveM({ environment: "client" });
vi.useFakeTimers();

// ... call code that checks `GetGameTimer() - lastUsed < cooldownMs`
await advanceGameTime(cooldownMs); // a FiveM-flavored alias for vi.advanceTimersByTimeAsync
// ... the cooldown has now "elapsed"

vi.useRealTimers(); // see "Known limitations" below for why this matters
```

`Wait` (see [Threads](#threads)) is built on the real global `setTimeout`,
so once `vi.useFakeTimers()` is active, `Wait` — and any `setTimeout`/
`setInterval` your own code calls directly — is automatically intercepted
too; nothing else needs to change. `GetGameTimer`/`GetNetworkTime` are
wired to `Date.now()`, which fake timers advance together with the timer
queue, so a native reading "how long has it been" stays consistent with
`Wait`-based code in the same test. `GetGameTimer` resets to ~0 every
`setupFiveM()` call, matching a fresh session — see `examples/cooldown.client.ts`
for a full cooldown-gated command tested this way, including a caveat
about a script's *own* module-level state (its cooldown cache) not being
something this framework can reset for you.

### Exports

`exports('key', fn)` registers under the (mocked) `GetCurrentResourceName()`.
Use `mockExport(resourceName, key, fn)` to stub another resource's export
that your script under test calls via `exports.otherResource.key(...)`.

**Inside your own script/test files** (not third-party packages — see
[Known limitations](#known-limitations)), reference it as
`globalThis.exports(...)`, not bare `exports(...)`.

### Top-level native calls in dependencies

`beforeEach(() => setupFiveM(...))` installs natives too late for anything
that touches a native or `exports` at *module-evaluation time* rather than
inside a function (a common pattern: caching `GetCurrentResourceName()` in a
top-level `const`, or a library that does `exports.someResource.X` as soon
as it's imported — `@overextended/ox_lib`'s `cache` and
`@overextended/ox_core`'s own package both do this). ES module imports are
evaluated *before any hook runs*, so by the time `beforeEach` fires, an
eagerly-evaluated dependency has already thrown a `ReferenceError`.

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

## ox_core

`fivem-ts-testing-framework/ox_core` is a preset for testing resources that
depend on [`@overextended/ox_core`](https://overextended.dev/ox_core).
ox_core's npm package is a thin wrapper — every operation ultimately calls
`exports.ox_core.<Name>(...)`, and `player.someMethod()`/`vehicle.someMethod()`/
`account.someMethod()` calls are proxied through a generic
`CallPlayer(source, method, ...args)`-style RPC bridge. The set of proxyable
method names is read **once**, at the moment `@overextended/ox_core/server`
(or `/client`) is imported — so this preset has to be installed before that
import happens, same as [Top-level native calls](#top-level-native-calls-in-dependencies)
above. The easiest way is the combined setup file:

```ts
// vitest.config.ts
export default defineConfig({
  test: {
    setupFiles: ["fivem-ts-testing-framework/ox_core/setup-server"],
  },
});
```

Then in a test:

```ts
import { mockOxCorePlayer } from "fivem-ts-testing-framework/ox_core";
import { registerPoliceCommand } from "./police-command.server";

it("lets a police officer arrest someone", () => {
  mockOxCorePlayer(1, { charId: 10 }, { getGroup: (name) => (name === "police" ? 3 : 0) });
  source = 1;

  registerPoliceCommand();
  TriggerEvent("command:arrest", 42);
  // ... assert on whatever your handler did
});
```

- `mockOxCorePlayer(source, data, methods)` / `mockOxCoreVehicle(vin, data, methods)`
  / `mockOxCoreAccount(accountId, data, methods)` register a fake
  player/vehicle/account. `data` backs the plain fields (`GetPlayer(source).charId`,
  etc.); `methods` backs `player.<method>(...)` calls — only methods you
  supply do anything, since the real implementation lives in ox_core's
  actual FiveM resource, not its npm package.
- `mockOxCoreGroup(name, data)` is sugar for `GlobalState.set('group.'+name, data)`,
  matching ox_core's real `GetGroup()`.
- `installOxCorePreset({ extraPlayerMethods, extraVehicleMethods, extraAccountMethods })`
  is what `/ox_core/setup-server` calls for you; use it directly (from your
  own `setupFiles` entry, after `setupFiveM`) if you need to extend the
  default method list — see the doc comment in `src/ox_core/index.ts` for
  the full default list and why it has to be extended *here*, not per-mock-call.
- Mutation entrypoints like `CreateVehicle`/`CreateAccount` aren't
  pre-stubbed. Mock them directly: `mockExport('ox_core', 'CreateVehicle', ...)`.

If your Vitest config also needs to load `@overextended/ox_core` (or another
resource-provided package with the same `exports.resourceName` pattern) and
it fails to resolve with a directory-import error, see the
`server.deps.inline` + custom transform plugin pattern in this repo's own
`vitest.config.ts` — that's the general fix for a third-party package that
needs `deps.inline` (which reintroduces the `exports` shadowing problem from
[Known limitations](#known-limitations), since inlining puts the package
through the same transform your own project source goes through).

## oxmysql (real database)

`fivem-ts-testing-framework/oxmysql` backs `exports.oxmysql` with a **real**
MariaDB/MySQL connection (via [`mysql2`](https://github.com/sidorares/node-mysql2))
instead of mocking query results — the SQL your code sends actually runs.
Use this when you want to test real query correctness (schema constraints,
joins, an actual `INSERT ... ON DUPLICATE KEY UPDATE`) rather than
hand-write fake responses for every query shape.

### Local database

```sh
npm run db:up    # starts MariaDB in Docker (docker-compose.yml), waits for it to be healthy
npm run test:db  # runs examples/db-integration/ against it
npm run db:down  # stops it and removes its data volume
```

`test:db` is a separate Vitest config (`vitest.db.config.ts`) and script —
deliberately not part of `npm test` / `vitest run`, so the normal,
dependency-free suite never needs Docker running to pass.

### Usage

```ts
// vitest.db.config.ts (or your own db-focused config)
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["fivem-ts-testing-framework/oxmysql/setup-server"],
  },
});
```

```ts
import { beforeAll, beforeEach } from "vitest";
import { loadOxMysqlSchema, truncateOxMysqlTables } from "fivem-ts-testing-framework/oxmysql";

beforeAll(() => loadOxMysqlSchema("./schema.sql")); // run your schema once
beforeEach(() => truncateOxMysqlTables(["playtime"])); // clean slate every test
```

Like `@overextended/ox_core`, `@overextended/oxmysql`'s own package reads
`global.exports.oxmysql` at module-evaluation time, so this needs the
`setupFiles` pattern too (see
[Top-level native calls in dependencies](#top-level-native-calls-in-dependencies)).
Unlike ox_core, it doesn't need `server.deps.inline` or the transform
plugin — its published package has no directory-import issue, and its own
source explicitly targets `global.exports` rather than the bare identifier,
sidestepping the shadowing problem on its own.

- `installOxMysqlBridge(options?)` connects once (reused across
  `beforeEach` calls — see the doc comment in `src/oxmysql/setup-server.ts`
  for why) and installs `query`/`single`/`scalar`/`update`/`insert`/`prepare`/
  `rawExecute`/`transaction`/`isReady`/`awaitConnection`/`startTransaction`,
  matching the raw `exports.oxmysql.<method>(query, params, callback, resourceName, isPromise)`
  protocol `@overextended/oxmysql`'s wrapper calls — but every handler is
  also directly awaitable without a callback. Defaults read
  `FIVEM_TEST_DB_HOST`/`_PORT`/`_USER`/`_PASSWORD`/`_NAME`, matching
  `docker-compose.yml`; pass `options` (or an `options.uri`) to point
  elsewhere.
- `loadOxMysqlSchema(sqlFilePath)` runs a `.sql` file's statements —
  bootstrap your schema once, typically in `beforeAll`.
- `truncateOxMysqlTables(tableNames)` empties the given tables — call
  between tests for isolation against the one shared real database. `prepare`
  and `rawExecute` behave like `query` here (this bridge doesn't
  distinguish them); `transaction`/`startTransaction` run on one real
  connection with commit/rollback.
- `getOxMysqlPool()` returns the underlying `mysql2` pool for anything not
  wrapped above. `closeOxMysqlBridge()` closes it — call once in `afterAll`,
  not between tests.
- CI runs this suite too, in its own job with a MariaDB service container
  (see `.github/workflows/ci.yml`) — using the same env var defaults as
  `docker-compose.yml`, so no extra configuration was needed there.

## Regenerating the native list

```sh
npm run generate:natives
```

Re-run this after bumping `@citizenfx/client`/`@citizenfx/server` to pick up
newly added natives. It parses `natives_universal.d.ts` / `natives_server.d.ts`
and writes `src/generated/{client,server}-natives.json`.

## Known limitations

- **`exports` must be referenced as `globalThis.exports(...)`, not bare
  `exports(...)`, inside your own project's source** (test files and the
  scripts they import, if those scripts live in your project). Vitest
  executes project source through `vite-node`, which wraps modules in a
  Node-style `(exports, require, module, __filename, __dirname) => {...}`
  function for CJS interop, and that gives every module its own local
  `exports` binding shadowing the FiveM global of the same name. This does
  **not** affect real `node_modules` dependencies (like
  `@overextended/ox_core`) under normal circumstances — Vitest lets Node's
  own ESM loader handle those untouched, and real ESM correctly falls
  through to `globalThis.exports` for an unbound bare identifier. It only
  becomes a problem for a dependency if that dependency also needs
  `server.deps.inline` for an unrelated reason (see [ox_core](#ox_core)
  above) — there's no config flag to turn the CJS-interop wrapping off for
  an inlined module, so that case needs the transform-plugin workaround.
  None of the ~10,000 actual natives collide with vite-node's wrapper
  parameter names, so this only ever affects `exports`. See
  `examples/bank.server.ts` for the in-project workaround in context.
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
- **The oxmysql bridge needs a real database** (`npm run db:up`) and only
  covers `exports.oxmysql` — it doesn't give ox_core's *own* internal
  persistence (the `mariadb` pool inside the actual ox_core FiveM resource)
  a real backing database, since that lives outside the npm package this
  framework can reach. It's for your own resource's custom SQL, run through
  oxmysql, same as [ox_core](#ox_core)'s preset is for ox_core's own
  exposed API surface — the two are independent.
- **`vi.useFakeTimers()` leaks across tests in the same file if you don't
  pair it with `vi.useRealTimers()`** (in `afterEach`, typically) — this is
  Vitest's own behavior, not specific to this framework, but it bites
  harder here because a leftover fake clock silently stops any other
  test's `Wait()` calls from ever resolving (they're real `setTimeout`
  calls that nothing is left to advance). See [Time](#time).
- **A script's own module-level state isn't something this framework can
  reset** — e.g. a cooldown cache keyed by a value from `GetGameTimer()`,
  which itself resets every `setupFiveM()` call. See the comment in
  `examples/cooldown.client.test.ts` for what that looks like when it bites,
  and structure tests (or the script) to avoid relying on such state
  surviving between them.
