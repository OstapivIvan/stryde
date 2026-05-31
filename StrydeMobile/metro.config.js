const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Exclude platform-specific lightningcss binaries that aren't installed on this OS.
// Metro's file watcher crashes if it tries to watch a non-existent directory.
const MISSING_OPTIONAL_DIRS = [
  'lightningcss-android-arm',
  'lightningcss-android-arm64',
  'lightningcss-darwin-arm64',
  'lightningcss-darwin-x64',
  'lightningcss-freebsd-x64',
  'lightningcss-linux-arm-gnueabihf',
  'lightningcss-linux-arm64-gnu',
  'lightningcss-linux-arm64-musl',
  'lightningcss-linux-x64-gnu',
  'lightningcss-linux-x64-musl',
  'lightningcss-win32-arm64-msvc',
  'lightningcss-win32-ia32-msvc',
];

const blockListEntries = MISSING_OPTIONAL_DIRS
  .map(pkg => path.join(__dirname, 'node_modules', pkg))
  .filter(p => {
    try { require('fs').statSync(p); return false; } catch { return true; }
  })
  .map(p => new RegExp(p.replace(/\\/g, '\\\\') + '.*'));

config.resolver.blockList = blockListEntries;

// Keep a web-only shim for expo-modules-core.
// On native platforms we must resolve the real package so expo-constants
// can read the manifest (required by expo-linking / expo-router).
const expoModulesCoreWebStub = path.resolve(__dirname, 'shims/expo-modules-core.web.js');
const expoModulesCoreNativeStub = path.resolve(__dirname, 'shims/expo-modules-core.native.js');

const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'expo-modules-core') {
    if (platform === 'web') {
      return { filePath: expoModulesCoreWebStub, type: 'sourceFile' };
    }
    // android / ios: package index.js is `module.exports = null`, so use shim
    return { filePath: expoModulesCoreNativeStub, type: 'sourceFile' };
  }
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
