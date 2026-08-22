// `@citizenfx/client`/`@citizenfx/server` type the native functions, but not
// the handful of JS-runtime-provided globals (CreateThread, RegisterNetEvent)
// that this framework also mocks. Declared here so consuming projects get
// type safety for them too, without having to write their own ambient types.
export {};

declare global {
  function CreateThread(callback: () => void | Promise<void>): void;
  function RegisterNetEvent(eventName: string, handler?: (...args: any[]) => void): void;
}
