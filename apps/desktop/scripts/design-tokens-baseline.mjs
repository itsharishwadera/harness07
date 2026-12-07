// Rewrites eslint-rules/design-tokens-baseline.json from the source as it is now:
// each file's count of hand-typed text sizes and hand-styled section labels.
// Run it after removing drift so the lower count becomes the new ceiling.
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { ESLint } from 'eslint'
import tseslint from 'typescript-eslint'

import { driftRule } from '../eslint-rules/design-tokens.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const counts = {}

const recorder = driftRule((_context, file, hits) => {
  if (hits.length > 0) {
    counts[file] = hits.length
  }
})

const eslint = new ESLint({
  cwd: ROOT,
  overrideConfig: [
    {
      files: ['src/**/*.{ts,tsx}'],
      ignores: ['src/**/*.test.{ts,tsx}'],
      languageOptions: { parser: tseslint.parser },
      plugins: { harness07: { rules: { 'design-tokens': recorder } } },
      rules: { 'harness07/design-tokens': 'error' }
    }
  ],
  overrideConfigFile: true
})

await eslint.lintFiles(['src/**/*.{ts,tsx}'])

const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(resolve(ROOT, 'eslint-rules/design-tokens-baseline.json'), `${JSON.stringify(sorted, null, 2)}\n`)

const total = Object.values(sorted).reduce((sum, n) => sum + n, 0)
console.log(`design-tokens baseline: ${total} in ${Object.keys(sorted).length} files`)
