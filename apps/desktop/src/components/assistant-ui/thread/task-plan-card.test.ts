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

  it('draws a reloaded reply whose list was written through the batched tool_call wrapper', () => {
    // How a stopped or reloaded turn comes back from the session store: the todo write sits
    // inside `tool_call` and the stored todo result is paired with that wrapper part.
    const wrapped = {
      args: { calls: [{ arguments: { merge: true, todos: [{ id: '2', status: 'in_progress' }] }, name: 'todo_list' }] },
      result: { todos: PLAN },
      storedResultToolName: 'todo_list',
      toolName: 'tool_call',
      type: 'tool-call'
    }

    const drawn = JSON.parse(planSignature([{ content: [wrapped], id: 'a' }], 'a')) as typeof PLAN

    expect(drawn.map(t => t.status)).toEqual(['completed', 'in_progress', 'pending'])
  })

  it('applies batched merge writes over the list so far when no todo result was paired', () => {
    const tick = {
      args: { calls: [{ arguments: { merge: true, todos: [{ id: '2', status: 'completed' }] }, name: 'todo_list' }] },
      result: { output: 'ok' },
      storedResultToolName: 'terminal',
      toolName: 'tool_call',
      type: 'tool-call'
    }

    const drawn = JSON.parse(planSignature([{ content: [todoCall(PLAN), tick], id: 'a' }], 'a')) as typeof PLAN

    expect(drawn.map(t => [t.content, t.status])).toEqual([
      ['Find the bug', 'completed'],
      ['Fix it', 'completed'],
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

  it("keeps an earlier turn's card when the user's next turn writes a new list", () => {
    const messages = [
      { content: [todoCall(PLAN)], id: 'a', role: 'assistant' },
      { content: [text('next task')], id: 'u2', role: 'user' },
      { content: [todoCall(PLAN.map(t => ({ ...t, status: 'pending' })))], id: 'c', role: 'assistant' }
    ]

    expect(planSignature(messages, 'a')).not.toBe('')
    expect(planSignature(messages, 'c')).not.toBe('')
  })
})
