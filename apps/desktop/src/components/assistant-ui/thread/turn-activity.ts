import { QUESTION_CARD_TOOLS } from '@/lib/chat-messages'
import { isSilentTool } from '@/lib/tool-render-class'

export interface ActivityPart {
  completedAt?: number
  result?: unknown
  text?: unknown
  toolName?: string
  type: string
}

// A sealed call carries a completion marker and no result.
const settled = (part: ActivityPart): boolean => part.result !== undefined || part.completedAt !== undefined

// A question card is the user's move, not the agent's: open, the user is
// answering it, and the turn footer steps aside for that wait.
const isQuestionCard = (part: ActivityPart): boolean =>
  part.type === 'tool-call' && QUESTION_CARD_TOOLS.has(part.toolName ?? '')

/**
 * The newest tool call still in flight that puts a row on screen, or '': what
 * the turn footer names as the turn's current phase ("Running", "Editing").
 * Silent tools don't count: `todo` is hoisted to its own panel and a
 * reaction's UI is the emoji landing on the bubble, so a wait on one of those
 * reads as plain thinking.
 */
export function runningToolName(content: readonly ActivityPart[]): string {
  for (let index = content.length - 1; index >= 0; index--) {
    const part = content[index]

    if (part.type === 'tool-call' && !settled(part) && !isSilentTool(part.toolName ?? '') && !isQuestionCard(part)) {
      return part.toolName || 'tool'
    }
  }

  return ''
}
