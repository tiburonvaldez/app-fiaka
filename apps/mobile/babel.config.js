const path = require('path');

// Resolve babel-preset-expo from the same place as our own installed `expo` package.
// A stray, differently-versioned copy can get hoisted to the monorepo root (npm
// workspace hoisting), and Node's default 'babel-preset-expo' resolution would pick
// that one up instead — silently dropping SDK-version-specific babel plugins (e.g.
// the expo-router plugin that inlines process.env.EXPO_ROUTER_APP_ROOT).
const expoPkgPath = require.resolve('expo/package.json', { paths: [__dirname] });
const babelPresetExpoPath = require.resolve('babel-preset-expo', {
  paths: [path.dirname(expoPkgPath)],
});

module.exports = function (api) {
  api.cache(true);
  return {
    presets: [babelPresetExpoPath],
    plugins: [
      ['module-resolver', {
        root: ['.'],
        alias: {
          '@': '.',
        },
      }],
      'react-native-reanimated/plugin',
    ],
  };
};
