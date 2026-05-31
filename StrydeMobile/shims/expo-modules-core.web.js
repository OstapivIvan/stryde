// Web shim for expo-modules-core
export function requireNativeModule() { return {}; }
export function requireOptionalNativeModule() { return null; }
export function requireNativeViewManager() { return null; }
export function createPermissionHook() { return () => [{ status: 'granted' }, async () => ({ status: 'granted' })]; }
export function createRunOnJS() { return (fn) => fn; }
export function createSharedNodeConnection() { return {}; }
export const NativeModulesProxy = {};
export const EventEmitter = class { addListener() { return { remove() {} }; } removeAllListeners() {} emit() {} };
export const SharedObject = class {};
export const SharedRef = class {};
export const Platform = { OS: 'web' };
export const CodedError = class extends Error { constructor(code, msg) { super(msg); this.code = code; } };
export const UnavailabilityError = class extends Error { constructor(mod, fn) { super(`${mod}.${fn} is not available on web`); } };
