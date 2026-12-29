const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Phase 0 tests (npm run test:phase0) start Metro with IRILIA_E2E_HARNESS=1 to load the
// test harness instead of the app. Normal builds never set it.
if (process.env.IRILIA_E2E_HARNESS === '1') {
  const { FileStore } = require('metro-cache');
  const entry = path.resolve(__dirname, 'index.ts');
  const swap = {
    './App': path.resolve(__dirname, 'e2e/phase0/native/harness/App.tsx'),
    './src/firebase': path.resolve(__dirname, 'e2e/phase0/native/harness/noFirebase.ts'),
  };
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (context.originModulePath === entry && swap[moduleName]) {
      return { type: 'sourceFile', filePath: swap[moduleName] };
    }
    return context.resolveRequest(context, moduleName, platform);
  };
  // Keep harness bundles out of the app's Metro cache.
  config.cacheStores = [new FileStore({ root: path.resolve(__dirname, 'e2e/.cache/metro') })];
}

module.exports = config;
