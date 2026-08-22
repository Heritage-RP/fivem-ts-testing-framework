/**
 * Mocks the `Citizen` global. This is the low-level object the CitizenFX
 * runtime bootstrap uses internally to implement native invocation, event
 * dispatch and ref functions — resource scripts almost never call it
 * directly (they call the generated native wrapper functions instead), so
 * this is a light, mostly no-op stub kept around for API completeness and
 * to avoid a `ReferenceError` if something does touch it.
 */
export interface CitizenMock {
  trace(...args: string[]): void;
  setTickFunction(callback: Function): void;
  setEventFunction(callback: Function): void;
  setCallRefFunction(callback: Function): void;
  setDeleteRefFunction(callback: Function): void;
  setDuplicateRefFunction(callback: Function): void;
  canonicalizeRef(ref: number): string;
  invokeFunctionReference(ref: string, args: Uint8Array): Uint8Array;
  getTickCount(): number;
  invokeNative(hash: string, ...args: unknown[]): unknown;
  startProfiling(name?: string): void;
  stopProfiling(name?: string): unknown;
  pointerValueIntInitialized(): unknown;
  pointerValueFloatInitialized(): unknown;
  pointerValueInt(): unknown;
  pointerValueFloat(): unknown;
  pointerValueVector(): unknown;
  returnResultAnyway(): unknown;
  resultAsInteger(): unknown;
  resultAsFloat(): unknown;
  resultAsString(): unknown;
  resultAsVector(): unknown;
  resultAsLong(): unknown;
  resultAsObject(): unknown;
  makeRefFunction(refFunction: Function): string;
}

const nativeInvocations = new Map<string, (...args: unknown[]) => unknown>();

/** Overrides what `Citizen.invokeNative(hash, ...)` returns for a given native hash. */
export function mockInvokeNative(hash: string, fn: (...args: unknown[]) => unknown): void {
  nativeInvocations.set(hash, fn);
}

let nextRefId = 1;

export const Citizen: CitizenMock = {
  trace(...args) {
    console.log(...args);
  },
  setTickFunction() {},
  setEventFunction() {},
  setCallRefFunction() {},
  setDeleteRefFunction() {},
  setDuplicateRefFunction() {},
  canonicalizeRef(ref) {
    return String(ref);
  },
  invokeFunctionReference() {
    return new Uint8Array();
  },
  getTickCount() {
    return Date.now();
  },
  invokeNative(hash, ...args) {
    return nativeInvocations.get(hash)?.(...args);
  },
  startProfiling() {},
  stopProfiling() {
    return {};
  },
  pointerValueIntInitialized() {
    return {};
  },
  pointerValueFloatInitialized() {
    return {};
  },
  pointerValueInt() {
    return {};
  },
  pointerValueFloat() {
    return {};
  },
  pointerValueVector() {
    return {};
  },
  returnResultAnyway() {
    return {};
  },
  resultAsInteger() {
    return {};
  },
  resultAsFloat() {
    return {};
  },
  resultAsString() {
    return {};
  },
  resultAsVector() {
    return {};
  },
  resultAsLong() {
    return {};
  },
  resultAsObject() {
    return {};
  },
  makeRefFunction() {
    return `ref:${nextRefId++}`;
  },
};

export function resetCitizen(): void {
  nativeInvocations.clear();
  nextRefId = 1;
}
