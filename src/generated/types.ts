/**
 * Shared between devtools/generate-natives.ts (which produces the JSON files
 * in this directory) and the runtime core that consumes them.
 */
export type NativeReturnKind =
  | "void"
  | "boolean"
  | "number"
  | "string"
  | "any"
  | "array"
  | "tuple";

export interface NativeDescriptor {
  kind: NativeReturnKind;
  /** Only present when kind === "tuple": the kind of each tuple element. */
  elements?: NativeReturnKind[];
}

export type NativeRegistry = Record<string, NativeDescriptor>;
