import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const patchesDir = join(root, 'patches')
const packagesDir = join(root, 'node_modules', '@deepseek-ai')

if (!existsSync(packagesDir)) {
  console.log('node_modules/@deepseek-ai not installed yet; skipping patches.')
  process.exit(0)
}

const patches = existsSync(patchesDir)
  ? readdirSync(patchesDir).filter(name => name.endsWith('.patch')).sort()
  : []

const gitApply = (args, patchPath) => execFileSync('git', ['apply', ...args, patchPath], {
  cwd: root,
  stdio: 'pipe',
})

let failed = false
for (const name of patches) {
  const patchPath = join(patchesDir, name)
  try {
    gitApply(['--reverse', '--check'], patchPath)
    console.log(`already applied: ${name}`)
    continue
  } catch {}
  try {
    gitApply(['--check'], patchPath)
  } catch (error) {
    failed = true
    console.error(`patch does not apply cleanly: ${name}`)
    const detail = error.stderr?.toString() || String(error)
    if (detail) console.error(detail.trim())
    continue
  }
  gitApply([], patchPath)
  console.log(`applied: ${name}`)
}

if (failed) process.exitCode = 1
