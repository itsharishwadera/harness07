import type { ProviderUsageWindow } from '@hermes/shared'

const HOUR_MS = 3_600_000

/** How long each named plan window runs, so its pace can be judged from the reset time. */
const WINDOW_MS: Record<string, number> = {
  'Current session': 5 * HOUR_MS,
  'Current week': 168 * HOUR_MS,
  'Opus week': 168 * HOUR_MS,
  'Sonnet week': 168 * HOUR_MS
}

/** A window of unknown length still warns once this much of it is spent. */
const NEAR_LIMIT_PERCENT = 80

/** Too early in a window to project from: a burst in its first minutes is not a pace. */
const MIN_ELAPSED_FRACTION = 0.05

export interface UsageWarning {
  /** `pace`: at this rate the window runs out before it resets. `near`: most of it is spent. */
  kind: 'near' | 'pace'
  /** Identifies this window until it resets (the dismissal key). */
  key: string
  percent: number
  resetMs: null | number
  window: ProviderUsageWindow
}

function warningFor(window: ProviderUsageWindow, now: number): null | UsageWarning {
  const percent = Math.max(0, Math.min(100, window.used_percent))
  const parsed = window.resets_at ? Date.parse(window.resets_at) : NaN
  const resetMs = Number.isFinite(parsed) ? parsed : null
  const key = `${window.label}|${window.resets_at ?? ''}`
  const length = WINDOW_MS[window.label]

  if (length && resetMs !== null && percent > 0 && percent < 100) {
    const elapsed = (length - (resetMs - now)) / length

    if (elapsed >= MIN_ELAPSED_FRACTION && elapsed < 1 && percent / elapsed >= 100) {
      return { key, kind: 'pace', percent, resetMs, window }
    }
  }

  return percent >= NEAR_LIMIT_PERCENT ? { key, kind: 'near', percent, resetMs, window } : null
}

/** The plan window most worth a warning above the composer, or null when every
 *  account-wide window is comfortably inside its limit. */
export function usageWarning(windows: readonly ProviderUsageWindow[], now: number): null | UsageWarning {
  const warnings = windows
    .filter(window => window.scope !== 'model' && Number.isFinite(window.used_percent))
    .map(window => warningFor(window, now))
    .filter((warning): warning is UsageWarning => warning !== null)

  return warnings.sort((a, b) => b.percent - a.percent)[0] ?? null
}

/**
 * Whether the user already closed this window's warning. Not key equality:
 * the provider recomputes `resets_at` on every poll, so it drifts by seconds
 * (04:00:00.17, then 03:59:58.9) and an exact key made a closed warning come
 * back. Same window = same label, reset within the hour; the next window of
 * any plan resets hours later.
 */
export function isUsageWarningDismissed(warning: UsageWarning, dismissedKey: string): boolean {
  const cut = dismissedKey.lastIndexOf('|')

  if (cut < 0 || dismissedKey.slice(0, cut) !== warning.window.label) {
    return false
  }

  const dismissedReset = Date.parse(dismissedKey.slice(cut + 1))

  if (warning.resetMs === null || !Number.isFinite(dismissedReset)) {
    return dismissedKey === warning.key
  }

  return Math.abs(dismissedReset - warning.resetMs) < HOUR_MS
}
