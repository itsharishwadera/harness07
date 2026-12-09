import { computed, type ReadableAtom } from 'nanostores'

import { $sessionStates } from '@/store/session-states'

// Output-token counter at the moment each live turn was first seen, keyed by
// session and turn start. The backend's usage ticks are cumulative for the
// session, so the turn's own count is the growth since then.
const baselines = new Map<string, number>()

/**
 * Output tokens the session's current turn has generated so far, for the
 * working row's "8.8K tokens" (Claude Code's turn footer). 0 between turns.
 * The ticks land after each model call, so the count steps, not streams.
 */
export function sessionTurnOutputTokens(sessionId: null | string): ReadableAtom<number> {
  return computed($sessionStates, states => {
    const state = sessionId ? states[sessionId] : undefined

    if (!sessionId || !state?.turnStartedAt) {
      return 0
    }

    const output = state.usage?.output ?? 0
    const key = `${sessionId}@${state.turnStartedAt}`
    let base = baselines.get(key)

    if (base === undefined) {
      // One live turn per session: an older turn's mark is done with.
      for (const stale of baselines.keys()) {
        if (stale.startsWith(`${sessionId}@`)) {
          baselines.delete(stale)
        }
      }

      base = output
      baselines.set(key, base)
    }

    return Math.max(0, output - base)
  })
}
