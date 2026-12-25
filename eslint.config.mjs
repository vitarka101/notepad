import { defineConfig, globalIgnores } from 'eslint/config'
import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['out/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ['docs/lessons/examples/**'], languageOptions: { globals: { console: 'readonly' } } },
)
