import { useStore } from '@nanostores/react'

import { resetText, useAccountUsage } from '@/app/shell/account-usage'
import { Codicon } from '@/components/ui/codicon'
import { useI18n } from '@/i18n'
import { isUsageWarningDismissed, usageWarning } from '@/lib/usage-pace'
import { formatPercentUsed } from '@/lib/usage-percent'
import { $dismissedUsageWarning, dismissUsageWarning } from '@/store/usage-warning'

/**
 * Claude Code's notice over the composer when a plan limit is close: on pace to
 * run out before it resets, or most of it spent. One line, closable; closed, it
 * stays closed until that window resets.
 */
export function UsageWarningCard() {
  const copy = useI18n().t.shell.statusbar.accountUsage
  const usage = useAccountUsage()
  const dismissed = useStore($dismissedUsageWarning)
  const windows = usage.inUse ? (usage.inUse.windows ?? []) : (usage.source?.windows ?? [])
  const warning = usageWarning(windows, Date.now())

  if (!warning || isUsageWarningDismissed(warning, dismissed)) {
    return null
  }

  const detail = [
    copy.windowLabels[warning.window.label] ?? warning.window.label,
    copy.used(formatPercentUsed(warning.percent / 100)),
    warning.resetMs === null ? null : resetText(warning.resetMs, copy)
  ].filter(Boolean)

  return (
    <div
      className="flex w-full min-w-0 items-center gap-2 rounded-[0.875rem] border border-[color-mix(in_srgb,var(--dt-foreground)_12%,transparent)] bg-(--composer-fill) py-1.5 pr-1.5 pl-3.5 text-[0.875rem] leading-5 shadow-[0_4px_20px_rgba(0,0,0,0.075)]"
      data-slot="usage-warning"
      role="status"
    >
      <p className="min-w-0 flex-1 truncate">
        <span className="text-(--ui-text-primary)">{warning.kind === 'pace' ? copy.onPace : copy.nearLimit}</span>
        <span className="text-(--ui-text-tertiary)"> · {detail.join(' · ')}</span>
      </p>
      <button
        aria-label={copy.dismissWarning}
        className="grid size-6 shrink-0 place-items-center rounded-[0.375rem] text-(--ui-text-tertiary) hover:bg-(--ui-control-hover-background) hover:text-foreground"
        onClick={() => dismissUsageWarning(warning.key)}
        type="button"
      >
        <Codicon name="close" size="0.875rem" />
      </button>
    </div>
  )
}
