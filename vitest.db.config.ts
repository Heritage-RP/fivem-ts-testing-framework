import { defineConfig } from "vitest/config";

// Separate from vitest.config.ts (and `npm test`) on purpose: these tests
// need a real database running (see docker-compose.yml / `npm run db:up`),
// so they shouldn't run — or fail confusingly — as part of the normal,
// dependency-free test suite. Run with `npm run test:db`.
export default defineConfig({
  test: {
    include: ["examples/db-integration/**/*.test.ts"],
    clearMocks: true,
    setupFiles: ["./src/oxmysql/setup-server.ts"],
    hookTimeout: 20_000,
  },
});
