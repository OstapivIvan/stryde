const fs = require('fs');
const path = require('path');

const nm = path.join(__dirname, '../node_modules');

// These packages have expo-module.config.json but NO app.plugin.js.
// When Expo CLI auto-detects them it falls back to importing their main entry
// in a Node.js context — which fails if the entry is TypeScript (.ts) source.
// A no-op stub is all Expo needs for the config phase.
const NEEDS_STUB = [
  'expo-web-browser',
  'expo-auth-session',
  'expo-modules-core',
  'expo-application',
  'expo-constants',
  'expo-crypto',
  'expo-keep-awake',
  'expo-linking',
];

for (const pkg of NEEDS_STUB) {
  const pluginPath = path.join(nm, pkg, 'app.plugin.js');
  if (!fs.existsSync(pluginPath)) {
    fs.writeFileSync(pluginPath, 'module.exports = (config) => config;\n');
    console.log(`postinstall: created ${pkg}/app.plugin.js`);
  }
}

// expo-modules-core package.json: do NOT touch main/exports.
// Metro handles TypeScript natively — src/index.ts is correct for bundling.
// We only needed Node.js safety (handled by the app.plugin.js stub above).
console.log('postinstall: done');
