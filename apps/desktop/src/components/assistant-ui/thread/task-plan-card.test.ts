import { describe, expect, it } from 'vitest'

import { planSignature } from './task-plan-card'

const todoCall = (todos: { content: string; id: string; status: string }[]) => ({
  args: { todos },
  result: JSON.stringify({ todos }),
  toolName: 'todo_list',
  type: 'tool-call'
})

const text = (value: string) => ({ text: value, type: 'text' })

const PLAN = [
  { content: 'Find the bug', id: '1', status: 'completed' },
  { content: 'Fix it', id: '2', status: 'in_progress' },
  { content: 'Test it', id: '3', status: 'pending' }
]

describe('task plan card: which reply draws the list', () => {
  it('draws nothing for a reply that wrote no task list', () => {
    const messages = [{ content: [text('hello')], id: 'a' }]

    expect(planSignature(messages, 'a')).toBe('')
  })

  it("draws the reply's newest list, in order", () => {
    const messages = [
      { content: [todoCall(PLAN.map(t => ({ ...t, status: 'pending' }))), text('working'), todoCall(PLAN)], id: 'a' }
    ]

    const drawn = JSON.parse(planSignature(messages, 'a')) as typeof PLAN

    expect(drawn.map(t => [t.content, t.status])).toEqual([
      ['Find the bug', 'completed'],
      ['Fix it', 'in_progress'],
      ['Test it', 'pending']
    ])
  })

  it('leaves the card to a later reply that rewrote the list, so no stale copy shows above it', () => {
    const messages = [
      { content: [todoCall(PLAN)], id: 'a' },
      { content: [text('in between')], id: 'b' },
      { content: [todoCall(PLAN.map(t => ({ ...t, status: 'completed' })))], id: 'c' }
    ]

    expect(planSignature(messages, 'a')).toBe('')
    expect(planSignature(messages, 'b')).toBe('')
    expect(planSignature(messages, 'c')).not.toBe('')
  })
})
