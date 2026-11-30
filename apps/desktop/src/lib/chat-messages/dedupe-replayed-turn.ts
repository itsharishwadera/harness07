import { chatMessageText } from './parts'
import type { ChatMessage } from './types'

const normalize = (text: string): string => text.replace(/\s+/g, ' ').trim()

const toolCallIdOf = (part: ChatMessage['parts'][number]): string | undefined =>
  part.type === 'tool-call' && typeof part.toolCallId === 'string' ? part.toolCallId : undefined

/**
 * Drop the live copy of a turn that the transcript already shows from history.
 *
 * When a chat is reopened mid-turn (the onboarding chat's scripted greeting and
 * its name card are the common case), the persisted rows hydrate AND the
 * still-running turn replays them live: an `interim` bubble with the same text
 * and a stream bubble carrying the same tool call. Both paint, so the greeting
 * and its card show twice. The earlier (persisted) copy wins; only exact
 * repeats inside the current turn are removed.
 */
export function dedupeReplayedTurn(messages: ChatMessage[]): ChatMessage[] {
  const lastUserIndex = messages.findLastIndex(message => message.role === 'user' && !message.hidden)
  const seenText = new Set<string>()
  const seenToolCalls = new Set<string>()
  let changed = false

  const kept = messages.flatMap((message, index) => {
    if (index <= lastUserIndex || message.role !== 'assistant') {
      return [message]
    }

    const text = normalize(chatMessageText(message))

    if (message.interim && text && seenText.has(text) && message.parts.every(part => part.type === 'text')) {
      changed = true

      return []
    }

    const parts = message.parts.filter(part => {
      const id = toolCallIdOf(part)

      return !id || !seenToolCalls.has(id)
    })

    for (const part of message.parts) {
      const id = toolCallIdOf(part)

      if (id) {
        seenToolCalls.add(id)
      }
    }

    if (text) {
      seenText.add(text)
    }

    if (parts.length === message.parts.length) {
      return [message]
    }

    changed = true

    return parts.length > 0 ? [{ ...message, parts }] : []
  })

  return changed ? kept : messages
}
