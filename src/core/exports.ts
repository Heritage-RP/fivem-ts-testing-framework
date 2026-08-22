/**
 * Mocks the `exports` global. In real FiveM, `exports` is both callable
 * (`exports('key', fn)` registers an export of the *current* resource) and
 * indexable by resource name (`exports.other_resource.key(...)` calls
 * another resource's export).
 *
 * There's no real resource manifest in a test, so "current resource name"
 * is read from the (mocked) `GetCurrentResourceName` native, falling back to
 * a fixed name if it hasn't been configured. Other resources' exports are
 * registered explicitly via `mockExport`.
 */
export type ExportFunction = (...args: any[]) => unknown;
export type CitizenExports = ((exportKey: string | number, exportFunction: ExportFunction) => void) & {
  [resourceName: string]: Record<string | number, ExportFunction>;
};

const DEFAULT_RESOURCE_NAME = "test-resource";

const exportsByResource = new Map<string, Map<string | number, ExportFunction>>();

function currentResourceName(): string {
  try {
    const getName = (globalThis as Record<string, unknown>).GetCurrentResourceName as
      | (() => string)
      | undefined;
    const name = getName?.();
    return name || DEFAULT_RESOURCE_NAME;
  } catch {
    return DEFAULT_RESOURCE_NAME;
  }
}

export function mockExport(resourceName: string, exportKey: string | number, fn: ExportFunction): void {
  if (!exportsByResource.has(resourceName)) exportsByResource.set(resourceName, new Map());
  exportsByResource.get(resourceName)!.set(exportKey, fn);
}

export function createExportsGlobal(): CitizenExports {
  const register = (exportKey: string | number, exportFunction: ExportFunction) => {
    mockExport(currentResourceName(), exportKey, exportFunction);
  };

  return new Proxy(register, {
    get(_target, resourceName) {
      if (typeof resourceName !== "string") return undefined;
      return new Proxy(
        {},
        {
          get(_t, exportKey) {
            if (typeof exportKey !== "string") return undefined;
            return exportsByResource.get(resourceName)?.get(exportKey);
          },
        },
      );
    },
  }) as unknown as CitizenExports;
}

export function resetExports(): void {
  exportsByResource.clear();
}
