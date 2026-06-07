const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// Force single copies of React to prevent "Invalid hook call" from version mismatch
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  'react': path.resolve(monorepoRoot, 'node_modules/react'),
  'react-dom': path.resolve(monorepoRoot, 'node_modules/react-dom'),
  'react-native': path.resolve(projectRoot, 'node_modules/react-native'),
};

config.serializer = config.serializer || {};
const existingPolyfills = config.serializer.polyfillModuleNames || [];
config.serializer.polyfillModuleNames = [
  path.resolve(projectRoot, 'src/polyfills.js'),
  ...existingPolyfills,
];

// Redirect RN's stub URL.js to our patch by checking the RESOLVED file path.
// This catches both absolute imports and relative imports (../Blob/URL from setUpXHR.js).
const RN_URL_PATH = path
  .join('react-native', 'Libraries', 'Blob', 'URL.js')
  .replace(/\\/g, '/');

const LOGBOX_SOURCE_MAP_STATUS_PATH = path
  .join('react-native', 'Libraries', 'LogBox', 'UI', 'LogBoxInspectorSourceMapStatus.js')
  .replace(/\\/g, '/');

const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const maybeUrl =
    moduleName.includes('Blob/URL') ||
    moduleName === '../Blob/URL' ||
    moduleName.endsWith('/URL');

  if (maybeUrl) {
    const resolved = context.resolveRequest(context, moduleName, platform);
    if (
      resolved &&
      resolved.filePath &&
      resolved.filePath.replace(/\\/g, '/').endsWith(RN_URL_PATH)
    ) {
      return {
        filePath: path.resolve(projectRoot, 'src/patches/URL.js'),
        type: 'sourceFile',
      };
    }
    return resolved;
  }

  if (moduleName.includes('LogBoxInspectorSourceMapStatus')) {
    return {
      filePath: path.resolve(projectRoot, 'src/patches/LogBoxInspectorSourceMapStatus.js'),
      type: 'sourceFile',
    };
  }

  // Force single React copy — prevents "Invalid hook call" from version mismatch in monorepo
  if (
    moduleName === 'react' ||
    moduleName === 'react/jsx-runtime' ||
    moduleName === 'react/jsx-dev-runtime' ||
    moduleName === 'react-dom'
  ) {
    return {
      filePath: require.resolve(moduleName, { paths: [monorepoRoot] }),
      type: 'sourceFile',
    };
  }

  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
