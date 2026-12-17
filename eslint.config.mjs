import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      'no-console': 'warn',
    },
  },
  {
    // Script CLI (seed, reset, worker) được in ra console
    files: ['prisma/**', 'scripts/**', 'src/worker/**'],
    rules: { 'no-console': 'off' },
  },
  {
    files: ['src/app/**', 'src/components/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [{ name: '@/server/db', message: 'Chỉ truy cập CSDL qua src/server/services/*.' }] },
      ],
    },
  },
  globalIgnores(['.next/**', 'out/**', 'build/**', 'dist/**', 'next-env.d.ts', 'src/generated/**', 'playwright-report/**', 'test-results/**']),
])

export default eslintConfig
