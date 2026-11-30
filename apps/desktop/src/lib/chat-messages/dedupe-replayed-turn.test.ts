import { describe, expect, it } from 'vitest'

import { dedupeReplayedTurn } from './dedupe-replayed-turn'
import type { ChatMessage } from './types'

const GREETING = "Hi, I'm Hermes. Let's set things up for you. Then we'll get something cool done."

const text = (value: string) => ({ type: 'text' as const, text: value })

const card = (toolCallId: string) =>
  ({ type: 'tool-call', toolCallId, toolName: 'setup_beat', args: {}, argsText: '{}' }) as ChatMessage['parts'][number]

describe('dedupeReplayedTurn', () => {
  it('shows a reopened onboarding greeting and its card once', () => {
    const messages: ChatMessage[] = [
      { id: 'hidden-prompt', role: 'user', hidden: true, parts: [text('[System note: first run]')] },
      { id: 'persisted', role: 'assistant', parts: [text(GREETING), card('call-1')] },
      { id: 'assistant-interim-1', role: 'assistant', interim: true, parts: [text(GREETING)] },
      { id: 'assistant-stream-2', role: 'assistant', parts: [card('call-1')] }
    ]

    expect(dedupeReplayedTurn(messages).map(message => message.id)).toEqual(['hidden-prompt', 'persisted'])
  })

  it('keeps a reply that repeats an earlier turn after a new user message', () => {
    const messages: ChatMessage[] = [
      { id: 'a1', role: 'assistant', parts: [text('Done.')] },
      { id: 'u1', role: 'user', parts: [text('again')] },
      { id: 'a2', role: 'assistant', interim: true, parts: [text('Done.')] }
    ]

    expect(dedupeReplayedTurn(messages)).toBe(messages)
  })

  it('keeps distinct interim commentary and new tool calls in the same turn', () => {
    const messages: ChatMessage[] = [
      { id: 'u', role: 'user', parts: [text('build it')] },
      { id: 'a1', role: 'assistant', interim: true, parts: [text('Reading files.')] },
      { id: 'a2', role: 'assistant', interim: true, parts: [text('Writing the patch.')] },
      { id: 'a3', role: 'assistant', parts: [card('call-2')] }
    ]

    expect(dedupeReplayedTurn(messages)).toBe(messages)
  })
})
