import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";

// vite-node wraps every module it transforms in a Node-style
// `(exports, require, module, ...) => {...}` function for CJS interop,
// which shadows the FiveM `exports` global with a per-module local object.
// node_modules deps normally skip this (they run as real, untransformed
// ESM via Node's own loader — see README "Known limitations"), but some
// packages (like @overextended/ox_core) need to be `deps.inline`d to work
// around an unrelated resolution issue, which puts them through this same
// transform. Reassigning the local `exports` parameter to `globalThis.exports`
// as the very first statement fixes it for exactly those inlined files,
// without touching how any other module resolves `exports`.
function fivemExportsShimPlugin(testedPackages: RegExp[]): Plugin {
  return {
    name: "fivem-ts-testing-framework:exports-shim",
    enforce: "post",
    transform(code, id) {
      if (!testedPackages.some((pattern) => pattern.test(id))) return null;
      return { code: `exports = globalThis.exports;\n${code}`, map: null };
    },
  };
}

export default defineConfig({
  test: {
    clearMocks: true,
    projects: [
      {
        test: {
          name: "default",
          include: ["test/**/*.test.ts", "examples/**/*.test.ts"],
          exclude: ["examples/ox-core-integration/**", "examples/db-integration/**"],
          clearMocks: true,
        },
      },
      {
        // ox_core's own package reads `exports.ox_core` at module-evaluation
        // time (see src/ox_core/index.ts's doc comment), so this project
        // needs its natives+exports+ox_core-preset installed via setupFiles
        // rather than the usual beforeEach(() => setupFiveM(...)) pattern.
        plugins: [fivemExportsShimPlugin([/@overextended\//])],
        test: {
          name: "ox_core-integration",
          include: ["examples/ox-core-integration/**/*.test.ts"],
          clearMocks: true,
          setupFiles: ["./src/ox_core/setup-server.ts"],
          server: {
            deps: {
              inline: [/@overextended\//],
            },
          },
        },
      },
    ],
  },
});
