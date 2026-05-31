// Native shim for expo-modules-core — delegates to globalThis.expo.modules
// populated by Expo Go before the bundle runs.
const { Platform } = require('react-native');
const { NativeModules } = require('react-native');
const modules = (globalThis.expo && globalThis.expo.modules) || {};

const FALLBACK_EXPO_CONFIG = {
  name: 'Stryde',
  slug: 'StrydeMobile',
  version: '1.0.0',
  scheme: 'stryde',
  // Prevent expo-linking from reading undefined hostUri in fallback mode.
  hostUri: '127.0.0.1:8081',
  android: { package: 'com.anonymous.StrydeMobile' },
};

const FALLBACK_EXPONENT_CONSTANTS = {
  appOwnership: 'expo',
  executionEnvironment: 'storeClient',
  // Prevent expo-linking/removeScheme from crashing on undefined linkingUri.
  linkingUri: 'exp://127.0.0.1:8081/--/',
  // expo-constants reads this as embedded app config fallback.
  manifest: FALLBACK_EXPO_CONFIG,
};

class CodedError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

class UnavailabilityError extends Error {
  constructor(moduleName, propertyName) {
    super(`${moduleName}.${propertyName} is not available on this platform`);
  }
}

function resolveNativeModule(name) {
  const direct = modules[name] || NativeModules[name];
  if (direct) return direct;

  // Expo Go/SDK aliases observed across platforms/versions.
  if (name === 'ExponentConstants') {
    return (
      modules.EXConstants ||
      NativeModules.EXConstants ||
      modules.ExpoConstants ||
      NativeModules.ExpoConstants ||
      FALLBACK_EXPONENT_CONSTANTS
    );
  }

  if (name === 'ExpoUpdates') {
    return (
      modules.ExpoUpdates ||
      NativeModules.ExpoUpdates ||
      modules.EXUpdates ||
      NativeModules.EXUpdates ||
      null
    );
  }

  return null;
}

export function requireNativeModule(name) {
  return resolveNativeModule(name) || {};
}
export function requireOptionalNativeModule(name) {
  return resolveNativeModule(name);
}
export function requireNativeViewManager(name) {
  return resolveNativeModule(name);
}
export const NativeModulesProxy = { ...NativeModules, ...modules };
export const EventEmitter = class { addListener() { } removeAllListeners() { } };
export function createPermissionHook() {
  return () => [{ status: 'granted' }, async () => ({ status: 'granted' })];
}
export function createRunOnJS() {
  return (fn) => fn;
}
export function createSharedNodeConnection() {
  return {};
}
export const SharedObject = class { };
export const SharedRef = class { };
export { CodedError, UnavailabilityError };
export { Platform };
