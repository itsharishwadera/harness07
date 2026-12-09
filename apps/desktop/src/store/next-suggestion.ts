import { atom, computed, type ReadableAtom } from 'nanostores'

/**
 * The backend's guess at each session's next message (`session.suggestion`,
 * sent after a completed turn), keyed by runtime session id: the composer's
 * ghost text, taken with Tab. A new turn starting makes it stale.
 */
export const $nextSuggestions = atom<Record<string, string>>({})

export function setSessionSuggestion(sessionId: string, text: string): void {
  const value = text.trim()
  const current = $nextSuggestions.get()

  if (!sessionId || !value || current[sessionId] === value) {
    return
  }

  $nextSuggestions.set({ ...current, [sessionId]: value })
}

export function clearSessionSuggestion(sessionId: string): void {
  const current = $nextSuggestions.get()

  if (!(sessionId in current)) {
    return
  }

  const { [sessionId]: _dropped, ...rest } = current

  $nextSuggestions.set(rest)
}

export const sessionSuggestion = (sessionId: null | string): ReadableAtom<string> =>
  computed($nextSuggestions, suggestions => (sessionId ? (suggestions[sessionId] ?? '') : ''))
