import { defineConfig } from "tsup";

// Declaration files are emitted separately via `tsc -p tsconfig.build.json`
// (see the `build` script in package.json): tsup's dts bundling goes through
// rollup-plugin-dts, which depends on TypeScript's classic compiler API that
// TypeScript 7's rewritten package no longer exposes.
//
// ESM only: this package's runtime imports `vi` from vitest, and vitest 4 is
// ESM-only (it throws if `require()`d), so a CJS build could never work.
export default defineConfig({
  entry: [
    "src/index.ts",
    "src/setup-client.ts",
    "src/setup-server.ts",
    "src/ox_core/index.ts",
    "src/ox_core/setup-server.ts",
    "src/oxmysql/index.ts",
    "src/oxmysql/setup-server.ts",
  ],
  format: ["esm"],
  dts: false,
  sourcemap: true,
  clean: true,
  target: "es2022",
});
