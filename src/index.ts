/// <reference path="./global.d.ts" />

export { setupFiveM, resetFiveM, teardownFiveM } from "./core/setup";
export type { SetupOptions } from "./core/setup";

export { mockNative, isNativeInstalled } from "./core/nativeRegistry";
export type { Environment } from "./core/nativeRegistry";

export { mockExport } from "./core/exports";
export type { ExportFunction } from "./core/exports";

export { mockInvokeNative } from "./core/citizen";

export { advanceTick } from "./core/threads";

export { isNetEventRegistered } from "./core/events";

export type { StateBag, EntityHandle } from "./core/stateBag";

export { spawnEntity, mockEntity, spawnPlayerPed, getEntityState } from "./core/world";
export type { EntityState } from "./core/world";

export { advanceGameTime } from "./core/time";
