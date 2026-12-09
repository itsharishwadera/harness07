import { describe, expect, it } from 'vitest'

import { runningToolName } from './turn-activity'

const text = (value: string) => ({ text: value, type: 'text' })

const call = (toolName: string, settled: boolean) => ({
  toolName,
  type: 'tool-call',
  ...(settled ? { result: 'ok' } : {})
})

describe('runningToolName', () => {
  it('names the newest call in flight, even with prose after it', () => {
    expect(runningToolName([call('read_file', false), call('terminal', false), text('meanwhile')])).toBe('terminal')
  })

  it('is empty once every call has settled, with a result or sealed without one', () => {
    const sealed = { completedAt: 5, toolName: 'terminal', type: 'tool-call' }

    expect(runningToolName([text('working'), call('terminal', true), sealed])).toBe('')
  })

  it('skips silent tools and open question cards', () => {
    expect(runningToolName([call('todo', false), call('react_to_message', false)])).toBe('')
    expect(runningToolName([call('clarify', false)])).toBe('')
  })
})
