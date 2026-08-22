import type { NativeDescriptor } from "../generated/types";

/**
 * Produces a type-correct "empty" value for a native's declared return type,
 * so a mocked native that nobody has bothered to configure still behaves
 * plausibly (a boolean-returning native returns false, not undefined, etc).
 */
export function defaultValueFor(descriptor: NativeDescriptor): unknown {
  switch (descriptor.kind) {
    case "boolean":
      return false;
    case "number":
      return 0;
    case "string":
      return "";
    case "array":
      return [];
    case "tuple":
      return (descriptor.elements ?? []).map((kind) => defaultValueFor({ kind }));
    case "void":
    case "any":
    default:
      return undefined;
  }
}
