import type { ProviderUsageWindow } from '@hermes/shared'
import { describe, expect, it } from 'vitest'

import { isUsageWarningDismissed, usageWarning } from './usage-pace'

const NOW = Date.parse('2026-12-08T12:00:00Z')
const HOUR = 3_600_000

const session = (used_percent: number, hoursLeft: number): ProviderUsageWindow =>
  ({
    label: 'Current session',
    resets_at: new Date(NOW + hoursLeft * HOUR).toISOString(),
    used_percent
  }) as ProviderUsageWindow

describe('usageWarning', () => {
  it('warns when the session runs out before it resets', () => {
    // 2.5 of 5 hours gone, 60% spent: at this rate it ends early.
    expect(usageWarning([session(60, 2.5)], NOW)).toMatchObject({ kind: 'pace', percent: 60 })
  })

  it('stays quiet while usage keeps pace with the clock', () => {
    expect(usageWarning([session(40, 2.5)], NOW)).toBeNull()
  })

  it('does not project from the first minutes of a window', () => {
    expect(usageWarning([session(4, 4.9)], NOW)).toBeNull()
  })

  it('keeps a closed warning closed while the reported reset time drifts', () => {
    const at = (iso: string) => usageWarning([{ ...session(60, 2.5), resets_at: iso } as ProviderUsageWindow], NOW)!
    const closed = at('2026-12-08T14:30:00.173637+00:00').key

    expect(isUsageWarningDismissed(at('2026-12-08T14:29:57.902114+00:00'), closed)).toBe(true)
    expect(isUsageWarningDismissed(at('2026-12-08T14:30:01.5+00:00'), closed)).toBe(true)
    // The next window, or another plan window, is a new warning.
    expect(isUsageWarningDismissed(at('2026-12-08T16:00:00+00:00'), closed)).toBe(false)
    expect(isUsageWarningDismissed(at('2026-12-08T14:30:00.173637+00:00'), `Current week|${closed.split('|')[1]}`)).toBe(
      false
    )
    expect(isUsageWarningDismissed(at('2026-12-08T14:30:00Z'), '')).toBe(false)
  })

  it('warns near the limit and ignores per-model windows', () => {
    const model = { ...session(95, 1), label: 'Opus week', scope: 'model' } as ProviderUsageWindow
    const unknown = { label: 'Monthly', resets_at: null, used_percent: 85 } as unknown as ProviderUsageWindow

    expect(usageWarning([model], NOW)).toBeNull()
    expect(usageWarning([unknown, model], NOW)).toMatchObject({ kind: 'near', percent: 85 })
  })
})
