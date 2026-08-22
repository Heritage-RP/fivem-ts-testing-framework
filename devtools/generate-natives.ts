/**
 * Parses the native function declarations shipped inside @citizenfx/client and
 * @citizenfx/server (natives_universal.d.ts / natives_server.d.ts) and emits a
 * compact JSON map of native name -> return-type "kind" used to generate
 * type-correct default mock return values at runtime.
 *
 * These .d.ts files are a flat, machine-generated list of single-line
 * `declare function Name(params): ReturnType;` statements (CRLF line
 * endings), so a line-based parser is simpler and more robust here than
 * depending on the TypeScript compiler's (currently unstable/evolving) AST
 * API.
 *
 * Run with: npm run generate:natives
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { NativeDescriptor } from "../src/generated/types.ts";

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));

const DECLARE_LINE =
  /^declare function\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)\s*:\s*(.+);\s*$/;

function stripComments(text: string): string {
  return text.replace(/\/\*.*?\*\//g, "").trim();
}

/** Splits a tuple's inner contents on top-level commas (elements never nest further in these files). */
function splitTupleElements(inner: string): string[] {
  return inner
    .split(",")
    .map((part) => stripComments(part))
    .filter((part) => part.length > 0);
}

function classifyReturnType(raw: string): NativeDescriptor {
  const clean = stripComments(raw);

  if (clean === "void" || clean === "undefined") return { kind: "void" };
  if (clean === "boolean") return { kind: "boolean" };
  if (clean === "number") return { kind: "number" };
  if (clean === "string") return { kind: "string" };
  if (clean === "any") return { kind: "any" };
  if (clean.endsWith("[]")) return { kind: "array" };

  if (clean.startsWith("[") && clean.endsWith("]")) {
    const elements = splitTupleElements(clean.slice(1, -1)).map(
      (el) => classifyReturnType(el).kind,
    );
    return { kind: "tuple", elements };
  }

  return { kind: "any" };
}

function extractNatives(filePath: string): Record<string, NativeDescriptor> {
  const text = readFileSync(filePath, "utf8");
  const natives: Record<string, NativeDescriptor> = {};

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("declare function")) continue;

    const match = DECLARE_LINE.exec(line);
    if (!match) continue;

    const [, name, , returnType] = match;
    natives[name] = classifyReturnType(returnType);
  }

  return natives;
}

function main() {
  const clientDts = require.resolve("@citizenfx/client/natives_universal.d.ts");
  const serverDts = require.resolve("@citizenfx/server/natives_server.d.ts");

  const clientNatives = extractNatives(clientDts);
  const serverNatives = extractNatives(serverDts);

  const outDir = join(__dirname, "..", "src", "generated");
  writeFileSync(
    join(outDir, "client-natives.json"),
    JSON.stringify(clientNatives, null, 0),
  );
  writeFileSync(
    join(outDir, "server-natives.json"),
    JSON.stringify(serverNatives, null, 0),
  );

  console.log(
    `Generated ${Object.keys(clientNatives).length} client natives and ${
      Object.keys(serverNatives).length
    } server natives.`,
  );
}

main();
