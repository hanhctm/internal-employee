// Đóng gói worker thành dist/worker/index.js (giải alias @/…, JSX của mẫu email).
// Thư viện trong node_modules giữ nguyên (external), Prisma Client sinh ra trong src/generated được đóng gói kèm.
import { build } from 'esbuild'

await build({
  entryPoints: ['src/worker/index.ts'],
  outfile: 'dist/worker/index.js',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  packages: 'external',
  jsx: 'automatic',
  sourcemap: true,
  tsconfig: 'tsconfig.json',
  logLevel: 'info',
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
})
