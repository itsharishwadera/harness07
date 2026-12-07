// Keeps the one design (src/components/ui/design.ts) from drifting back: no hand-typed
// text sizes off the four-step scale, no hand-styled uppercase section labels.
// Files that already broke the rule sit in design-tokens-baseline.json with their count;
// the count may only go down. Regenerate it with `node scripts/design-tokens-baseline.mjs`.
import { readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BASELINE_PATH = resolve(ROOT, 'eslint-rules/design-tokens-baseline.json')

// 11px meta, 13px body, 14px transcript, 15px title; 12px is plain `text-xs`.
const SCALE = new Set(['0.6875rem', '0.8125rem', '0.875rem', '0.9375rem'])
const SIZE = /(?<![\w-])text-\[(\d*\.?\d+(?:rem|px|em))\]/g
// An uppercase, letter-spaced label with no surface of its own is a section header.
const HEADER = /(?<![\w:-])uppercase(?![\w-])/
const HEADER_SPACING = /(?<![\w:-])tracking-/
const NOT_A_HEADER = /(?<![\w-])(bg-|rounded|font-mono|border)/

export function findDrift(text) {
  const found = []

  for (const match of text.matchAll(SIZE)) {
    if (!SCALE.has(match[1])) {
      found.push(`text-[${match[1]}] is off the type scale: use textMeta / text-xs / textBody / textTitle from @/components/ui/design.`)
    }
  }

  if (HEADER.test(text) && HEADER_SPACING.test(text) && !NOT_A_HEADER.test(text)) {
    found.push('Hand-styled uppercase label: use sectionHeaderClass from @/components/ui/design.')
  }

  return found
}

export function relativeSource(filename) {
  return relative(ROOT, filename).split('\\').join('/')
}

let baseline

function baselineFor(file) {
  baseline ??= JSON.parse(readFileSync(BASELINE_PATH, 'utf8'))

  return baseline[file] ?? 0
}

/** The rule, with what to do once a file's drift is counted: report it, or record it. */
export function driftRule(onFile) {
  return {
    meta: {
      type: 'suggestion',
      docs: { description: 'Text sizes and section labels come from the design tokens.' },
      schema: []
    },
    create(context) {
      const hits = []

      const check = (node, text) => {
        for (const message of findDrift(text)) {
          hits.push({ message, node })
        }
      }

      return {
        Literal(node) {
          if (typeof node.value === 'string') {
            check(node, node.value)
          }
        },
        TemplateElement(node) {
          check(node, node.value.cooked ?? node.value.raw)
        },
        'Program:exit'(program) {
          onFile(context, relativeSource(context.filename), hits, program)
        }
      }
    }
  }
}

export const designTokensRule = driftRule((context, file, hits, program) => {
  const allowed = baselineFor(file)

  if (hits.length > allowed) {
    for (const { message, node } of hits) {
      context.report({ message, node })
    }
  } else if (hits.length < allowed) {
    context.report({
      message: `Design drift went down to ${hits.length} (baseline ${allowed}): run node scripts/design-tokens-baseline.mjs to lock it in.`,
      node: program
    })
  }
})

export default { rules: { 'design-tokens': designTokensRule } }
