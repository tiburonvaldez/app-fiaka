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

// Force single copies of React to prevent "Invalid hook call" from version mismatch.
// 'react' must resolve to apps/mobile's own pinned copy (exact version required by
// react-native's bundled react-native-renderer) — NOT the monorepo root, where
// apps/admin's unpinned "^19.0.0" range can hoist a newer react patch release and
// cause "Incompatible React versions: react / react-native-renderer" at runtime.
// 'react-native' is intentionally NOT aliased here: only apps/mobile depends on it,
// so npm may hoist it to either location depending on the lockfile — hardcoding a
// path here goes stale across installs. Metro's default resolution (nodeModulesPaths
// above, projectRoot before monorepoRoot) already finds the right copy.
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  'react': path.resolve(projectRoot, 'node_modules/react'),
  'react-dom': path.resolve(monorepoRoot, 'node_modules/react-dom'),
};

// Gradle deja artefactos en los `android/build` de los propios node_modules, y en
// Windows algunos de esos paths salen con caracteres inválidos (`?`). El watcher de
// Metro hace lstat sobre ellos y se cae con "UNKNOWN: unknown error, lstat ...",
// tumbando el dev server después de cada build nativo. Nada de eso hace falta para
// el bundle de JS, así que se excluye del crawl.
config.resolver.blockList = [
  /[\\/]android[\\/]build[\\/].*/,
  /[\\/]android[\\/]\.cxx[\\/].*/,
  /[\\/]android[\\/]\.gradle[\\/].*/,
  /[\\/]ios[\\/]build[\\/].*/,
];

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

  // Force single React copy — prevents "Invalid hook call" from version mismatch in monorepo.
  // 'react' resolves from apps/mobile (matches react-native-renderer's exact pinned version);
  // 'react-dom' (web-only) resolves from the monorepo root as before.
  if (
    moduleName === 'react' ||
    moduleName === 'react/jsx-runtime' ||
    moduleName === 'react/jsx-dev-runtime'
  ) {
    return {
      filePath: require.resolve(moduleName, { paths: [projectRoot] }),
      type: 'sourceFile',
    };
  }

  if (moduleName === 'react-dom') {
    return {
      filePath: require.resolve(moduleName, { paths: [monorepoRoot] }),
      type: 'sourceFile',
    };
  }

  // Same hoisting hazard as 'react': npm keeps re-hoisting a stale copy of these
  // native-module packages to the monorepo root on every install, no matter what
  // version apps/mobile pins. expo-modules-autolinking (native Android build) always
  // resolves them from apps/mobile/node_modules, so a Metro/native mismatch here
  // silently registers stale JS view configs against the newer native components —
  // e.g. "View config getter callback for component `RNSScreenContentWrapper` must
  // be a function (received undefined)".
  //
  // Two things that do NOT work here:
  //  - Passing a patched `nodeModulesPaths` to context.resolveRequest: Metro resolves
  //    relative to the requiring file's own directory, not this option.
  //  - Plain `require.resolve(moduleName, { paths })`: this uses Node's package.json
  //    "main"/"exports" resolution, which returns the precompiled lib/commonjs build
  //    instead of the source .tsx Metro would normally pick via the "react-native"
  //    package.json field — and building from the wrong entry point is what caused
  //    "Codegen didn't run for RNSScreen..." warnings and, in turn, event props like
  //    onHeaderHeightChange arriving as the wrong type at the native side.
  // Overriding `originModulePath` and delegating to Metro's own resolver keeps Metro's
  // normal file-type/entry-point selection (so codegen still runs) while forcing the
  // upward node_modules search to start from apps/mobile instead of wherever the
  // actual requiring file (e.g. a root-hoisted @react-navigation package) lives.
  // 'react-native' itself joined this list after discovering a stale duplicate
  // react-native@0.79.6 at the monorepo root (left over from before the SDK 54
  // upgrade). react-native-gesture-handler only exists at the root (never got
  // hoisted into apps/mobile), so its internal `require('react-native/...')`
  // calls resolved upward from ITS OWN directory and picked up the stale root
  // copy instead of apps/mobile's 0.81.5 — giving the app two separate RN
  // runtimes. Both tried to run InitializeCore.js and claim the same
  // non-configurable global (__FUSEBOX_REACT_DEVTOOLS_DISPATCHER__), and the
  // second attempt threw "property is not writable", cascading into
  // "_layout.tsx is missing the required default export".
  const FORCE_FROM_MOBILE = ['react-native-screens', 'react-native-safe-area-context', 'react-native', 'react-native-svg', 'expo-blur'];
  for (const pkg of FORCE_FROM_MOBILE) {
    if (moduleName === pkg || moduleName.startsWith(pkg + '/')) {
      return context.resolveRequest(
        { ...context, originModulePath: path.join(projectRoot, 'package.json') },
        moduleName,
        platform,
      );
    }
  }

  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
