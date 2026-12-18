// Đóng gói worker thành dist/worker/index.js (giải alias @/…, JSX của mẫu email)
// và seed thành dist/seed.js (để image production tạo danh mục + ADMIN đầu tiên mà không cần tsx).
// Thư viện trong node_modules giữ nguyên (external), Prisma Client sinh ra trong src/generated được đóng gói kèm.
import { build } from 'esbuild'

const common = {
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
}

await build({ ...common, entryPoints: ['src/worker/index.ts'], outfile: 'dist/worker/index.js' })
await build({ ...common, entryPoints: ['prisma/seed.ts'], outfile: 'dist/seed.js' })
