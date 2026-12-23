// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'evals/results/*'],
  },
  {
    // TypeScript already checks namespace members, and this rule misses enums that
    // packages re-export with `export *` (expo-notifications' AndroidImportance).
    files: ['**/*.ts', '**/*.tsx'],
    rules: { 'import/namespace': 'off' },
  },
]);
