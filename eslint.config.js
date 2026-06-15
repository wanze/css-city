import skipFormatting from '@vue/eslint-config-prettier/skip-formatting'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'

export default defineConfigWithVueTs(
  {
    name: 'app/files-to-lint',
    files: ['**/*.{ts,mts,tsx,vue}'],
  },
  {
    name: 'app/files-to-ignore',
    ignores: ['dist/**', 'node_modules/**'],
  },
  pluginVue.configs['flat/essential'],
  vueTsConfigs.recommended,
  {
    name: 'app/rules',
    rules: {
      // This is an application, not a component library — single-word component
      // names (Hud) are fine and don't risk colliding with native elements.
      'vue/multi-word-component-names': 'off',
    },
  },
  {
    // Type-declaration shims (e.g. the boilerplate `*.vue` module shim) need
    // intentionally loose types to act as a fallback for vue-tsc.
    name: 'app/declaration-files',
    files: ['**/*.d.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
    },
  },
  // Must come last: disables ESLint rules that would conflict with Prettier so
  // formatting is owned entirely by Prettier (`npm run format`).
  skipFormatting,
)
