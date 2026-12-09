import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { ClientSessionState } from '@/app/types'
import { I18nProvider } from '@/i18n'
import { $activeSessionId, $turnStartedAt } from '@/store/session'
import { $sessionStates } from '@/store/session-states'

import { ResponseLoadingIndicator } from './status'

const TURN_START = 1_000

function setSession(output: number, turnStartedAt: null | number = TURN_START) {
  $sessionStates.set({
    'session-a': {
      turnStartedAt,
      usage: { calls: 1, input: 50_000, output, total: 50_000 + output }
    } as unknown as ClientSessionState
  })
}

function renderIndicator() {
  return render(
    <I18nProvider configClient={null} initialLocale="en">
      <ResponseLoadingIndicator />
    </I18nProvider>
  )
}

afterEach(() => {
  cleanup()
  $activeSessionId.set(null)
  $turnStartedAt.set(null)
  $sessionStates.set({})
})

describe('working row token count', () => {
  it("counts only the output tokens this turn generated, not the session's", () => {
    $activeSessionId.set('session-a')
    $turnStartedAt.set(TURN_START)
    // 12,000 output tokens came from earlier turns.
    setSession(12_000)

    const { container } = renderIndicator()

    // Nothing generated yet: no count, just the time and the phase.
    expect(container.querySelector('[data-slot="aui_turn-tokens"]')).toBeNull()

    act(() => setSession(20_800))
    expect(container.querySelector('[data-slot="aui_turn-tokens"]')?.textContent).toBe('8.8k tokens')
    expect(container.textContent).toContain('Thinking')
  })

  it('starts again from zero on the next turn', () => {
    const first = TURN_START + 5_000

    $activeSessionId.set('session-a')
    $turnStartedAt.set(first)
    setSession(1_000, first)
    const { container } = renderIndicator()

    act(() => setSession(3_000, first))
    expect(container.querySelector('[data-slot="aui_turn-tokens"]')?.textContent).toBe('2k tokens')

    act(() => {
      $turnStartedAt.set(TURN_START + 60_000)
      setSession(3_000, TURN_START + 60_000)
    })
    expect(container.querySelector('[data-slot="aui_turn-tokens"]')).toBeNull()

    act(() => setSession(3_500, TURN_START + 60_000))
    expect(container.querySelector('[data-slot="aui_turn-tokens"]')?.textContent).toBe('500 tokens')
  })
})
