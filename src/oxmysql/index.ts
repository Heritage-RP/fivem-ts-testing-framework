/**
 * Backs `exports.oxmysql` with a **real** MariaDB/MySQL connection (via
 * `mysql2`) instead of mocking SQL results — queries actually execute
 * against a real database, e.g. the one `docker-compose.yml` in this repo
 * starts locally, or whatever you point it at. Use this when you want to
 * test actual query correctness (schema constraints, joins, real data)
 * rather than approximate it with hand-written fake responses.
 *
 * `@overextended/oxmysql`'s own npm wrapper (and any resource calling
 * `exports.oxmysql:query(...)` etc. directly) ultimately calls
 * `exports.oxmysql.<method>(query, params, callback, resourceName, isPromise)`
 * — see its published `MySQL.ts`. This installs exactly that surface, but
 * every handler is also directly awaitable (`await exports.oxmysql.query(...)`)
 * for resources that call it without a callback.
 *
 * Like `@overextended/oxmysql`'s own wrapper, this reads `exports.oxmysql`
 * at module scope in some consumers — install this via `setupFiles`
 * (`fivem-ts-testing-framework/oxmysql/setup-server`), not `beforeEach`. See
 * README "Top-level native calls in dependencies".
 */
import { readFileSync } from "node:fs";
import mysql from "mysql2/promise";
import { mockExport } from "../core/exports";

export interface OxMysqlBridgeOptions {
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  /** Full connection URI; overrides the individual fields above if given. */
  uri?: string;
}

type Callback = (result: unknown, error?: unknown) => void;
type SimpleMethod = "query" | "single" | "scalar" | "update" | "insert" | "prepare" | "rawExecute";
type TransactionItem =
  | string
  | [string, unknown]
  | { query: string; values?: unknown }
  | { query: string; parameters?: unknown };

function envOr(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

function defaultOptions(): Required<Omit<OxMysqlBridgeOptions, "uri">> {
  return {
    host: envOr("FIVEM_TEST_DB_HOST", "127.0.0.1"),
    port: Number(envOr("FIVEM_TEST_DB_PORT", "3306")),
    user: envOr("FIVEM_TEST_DB_USER", "fivem"),
    password: envOr("FIVEM_TEST_DB_PASSWORD", "fivem"),
    database: envOr("FIVEM_TEST_DB_NAME", "fivem_test"),
  };
}

let pool: mysql.Pool | undefined;

/** The underlying mysql2 pool, for anything this module doesn't wrap directly. Throws if `installOxMysqlBridge` hasn't run yet. */
export function getOxMysqlPool(): mysql.Pool {
  if (!pool) throw new Error("installOxMysqlBridge() hasn't been called yet.");
  return pool;
}

function firstColumnValue(row: Record<string, unknown> | undefined): unknown {
  if (!row) return null;
  const values = Object.values(row);
  return values.length ? values[0] : null;
}

function normalizeTransaction(items: TransactionItem[]): { query: string; params: unknown }[] {
  return items.map((item) => {
    if (typeof item === "string") return { query: item, params: undefined };
    if (Array.isArray(item)) return { query: item[0], params: item[1] };
    const params = "values" in item ? item.values : "parameters" in item ? item.parameters : undefined;
    return { query: item.query, params };
  });
}

async function runSimple(method: SimpleMethod, query: string, params: unknown, callback?: Callback): Promise<unknown> {
  try {
    const [result] = await pool!.query(query, params as any);
    let value: unknown;
    switch (method) {
      case "single":
        value = Array.isArray(result) ? (result[0] ?? null) : null;
        break;
      case "scalar":
        value = Array.isArray(result) ? firstColumnValue(result[0] as Record<string, unknown>) : null;
        break;
      case "update":
        value = (result as mysql.ResultSetHeader).affectedRows ?? 0;
        break;
      case "insert":
        value = (result as mysql.ResultSetHeader).insertId ?? null;
        break;
      default:
        value = result;
    }
    callback?.(value);
    return value;
  } catch (error) {
    if (callback) {
      callback(null, error);
      return null;
    }
    throw error;
  }
}

async function runTransaction(items: TransactionItem[], callback?: (result: boolean, error?: unknown) => void): Promise<boolean> {
  const connection = await pool!.getConnection();
  try {
    await connection.beginTransaction();
    for (const { query, params } of normalizeTransaction(items)) {
      await connection.query(query, params as any);
    }
    await connection.commit();
    callback?.(true);
    return true;
  } catch (error) {
    await connection.rollback();
    if (callback) {
      callback(false, error);
      return false;
    }
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Creates the connection pool (once — safe to call again, e.g. from a
 * per-test `beforeEach`, to re-register the exports without opening a new
 * pool) and installs `exports.oxmysql`. Defaults read `FIVEM_TEST_DB_HOST` /
 * `_PORT` / `_USER` / `_PASSWORD` / `_NAME`, matching this repo's
 * `docker-compose.yml`.
 */
export function installOxMysqlBridge(options: OxMysqlBridgeOptions = {}): void {
  if (!pool) {
    pool = options.uri
      ? mysql.createPool({ uri: options.uri, namedPlaceholders: true, waitForConnections: true, connectionLimit: 10 })
      : mysql.createPool({
          ...defaultOptions(),
          ...options,
          namedPlaceholders: true,
          waitForConnections: true,
          connectionLimit: 10,
        });
  }

  for (const method of ["query", "single", "scalar", "update", "insert", "prepare", "rawExecute"] as const) {
    mockExport("oxmysql", method, (query: string, params: unknown, callback?: Callback) =>
      runSimple(method, query, params, callback),
    );
  }

  mockExport("oxmysql", "transaction", (queries: TransactionItem[], _params: unknown, callback?: (result: boolean, error?: unknown) => void) =>
    runTransaction(queries, callback),
  );

  mockExport("oxmysql", "isReady", () => true);

  mockExport("oxmysql", "awaitConnection", async () => {
    const connection = await pool!.getConnection();
    connection.release();
    return true;
  });

  mockExport(
    "oxmysql",
    "startTransaction",
    async (run: (statement: string, params?: unknown) => Promise<unknown>) => {
      const connection = await pool!.getConnection();
      try {
        await connection.beginTransaction();
        const query = async (statement: string, params?: unknown) => {
          const [result] = await connection.query(statement, params as any);
          return result;
        };
        const result = await run(query as any);
        if (result === false) {
          await connection.rollback();
          return false;
        }
        await connection.commit();
        return true;
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },
  );
}

/** Runs a `.sql` file's statements against the connected database — for bootstrapping schema once before your suite runs. */
export async function loadOxMysqlSchema(sqlFilePath: string): Promise<void> {
  const sql = readFileSync(sqlFilePath, "utf8");
  const statements = sql
    .split(/;\s*[\r\n]/)
    .map((statement) => statement.trim())
    .filter(Boolean);

  for (const statement of statements) {
    await getOxMysqlPool().query(statement);
  }
}

/** Empties the given tables — call between tests for a clean slate against a shared real database. */
export async function truncateOxMysqlTables(tableNames: string[]): Promise<void> {
  const db = getOxMysqlPool();
  await db.query("SET FOREIGN_KEY_CHECKS = 0");
  for (const table of tableNames) {
    await db.query(`TRUNCATE TABLE \`${table}\``);
  }
  await db.query("SET FOREIGN_KEY_CHECKS = 1");
}

/** Closes the connection pool. Call once after your whole suite finishes (e.g. in `afterAll`), not between individual tests. */
export async function closeOxMysqlBridge(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
