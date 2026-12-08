import { useState } from 'react'

import { AccountUsagePanel, UsageRing, useAccountUsage } from '@/app/shell/account-usage'
import { Button } from '@/components/ui/button'
import { releaseTypingFocus } from '@/components/ui/keyboard-first'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { formatPercentUsed } from '@/lib/usage-percent'
import { cn } from '@/lib/utils'

/**
 * Plan usage ring beside the model and effort pickers: how much of the tightest
 * limit the account in use has spent, opening the per-window breakdown and the
 * account switcher. Absent for a provider that reports no plan usage.
 */
export function UsagePill({ className, disabled }: { className?: string; disabled: boolean }) {
  const copy = useI18n().t.shell.statusbar.accountUsage
  const usage = useAccountUsage()
  const [open, setOpen] = useState(false)

  if (!usage.source) {
    return null
  }

  const label =
    usage.percent === null ? copy.title : `${copy.title}: ${formatPercentUsed(usage.percent / 100)}`

  const setPopoverOpen = (next: boolean) => {
    setOpen(next)

    if (!next) {
      releaseTypingFocus()
    }
  }

  return (
    <Popover onOpenChange={setPopoverOpen} open={open}>
      <Tip label={label} side="top">
        <PopoverTrigger asChild>
          <Button
            aria-label={label}
            className={cn(
              'size-(--composer-control-size) shrink-0 rounded-[0.5rem] p-0 text-(--ui-text-tertiary)',
              'hover:bg-(--chrome-action-hover) hover:text-foreground',
              className
            )}
            data-testid="usage-pill"
            disabled={disabled}
            type="button"
            variant="ghost"
          >
            <UsageRing className="size-4" percent={usage.percent} />
          </Button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent align="end" className="w-90 max-w-[calc(100vw-2rem)] p-0" side="top" sideOffset={8}>
        <AccountUsagePanel usage={usage} />
      </PopoverContent>
    </Popover>
  )
}
