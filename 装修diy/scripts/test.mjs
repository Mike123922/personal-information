import { build } from 'esbuild'
import { spawn } from 'node:child_process'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outdir = path.join(root, '.test-dist')
await rm(outdir, { recursive: true, force: true })
await build({
  entryPoints: [
    path.join(root, 'tests', 'module1.test.ts'),
    path.join(root, 'tests', 'module2.test.ts'),
    path.join(root, 'tests', 'module3.test.ts'),
  ],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outdir,
  entryNames: '[name]',
})

const child = spawn(
  process.execPath,
  [
    '--test',
    '--test-isolation=none',
    path.join(outdir, 'module1.test.mjs'),
    path.join(outdir, 'module2.test.mjs'),
    path.join(outdir, 'module3.test.mjs'),
  ],
  { cwd: root, stdio: 'inherit' },
)
child.on('exit', code => {
  process.exitCode = code ?? 1
})
