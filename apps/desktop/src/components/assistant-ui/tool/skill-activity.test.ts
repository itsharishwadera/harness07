import { describe, expect, it } from 'vitest'

import { failedToolCount, summarizeToolRun } from './run-summary'

const skill = { type: 'tool-call' as const, toolName: 'skill_view', args: { name: 'research-notes' } }

describe('skill activity identity', () => {
  it('keeps each skill identity and failed outcome in mixed collapsed summaries', () => {
    const run = [
      { ...skill, result: 'instructions' },
      { ...skill, args: { name: 'second-skill' }, result: { error: 'not found' } },
      { toolName: 'terminal', args: { command: 'echo ok' }, result: { stdout: 'ok' } }
    ]

    const summary = summarizeToolRun(run, false)

    expect(summary).toContain('Loaded skill: research-notes')
    expect(summary).toContain('failed to load skill: second-skill')
    expect(summary).toContain('ran a command')
    // The failure is the red tag after the line, counted apart from the sentence.
    expect(failedToolCount(run)).toBe(1)
  })
})
