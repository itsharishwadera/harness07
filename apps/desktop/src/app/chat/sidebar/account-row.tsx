import { useState } from 'react'

import { AccountUsagePanel, useAccountUsage } from '@/app/shell/account-usage'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'

/** "harish" from "harish@example.com"; the label itself when it is not an email. */
export function accountShortName(nameOrEmail: string): string {
  return nameOrEmail.split('@', 1)[0] || nameOrEmail
}

/**
 * The rail's foot: who is signed in (the account the next message goes to),
 * with its plan. Opens the same plan usage + account switcher the composer's
 * ring does. Absent for a provider that reports no accounts.
 */
export function SidebarAccountRow() {
  const copy = useI18n().t.shell.statusbar.accountUsage
  const usage = useAccountUsage()
  const [open, setOpen] = useState(false)
  const account = usage.inUse

  if (!usage.source || !account) {
    return null
  }

  const full = account.email || account.label || copy.accountN(1)
  const name = accountShortName(full)

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <Tip label={full} side="top">
        <PopoverTrigger asChild>
        <button
          className="mb-1 flex h-10 w-full shrink-0 items-center gap-2.5 rounded-lg px-2 text-left text-[0.9375rem] text-(--ui-text-primary) [-webkit-app-region:no-drag] hover:bg-(--ui-control-hover-background)"
          data-slot="sidebar-account-row"
          type="button"
        >
          <span
            aria-hidden
            className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-[0.75rem] font-medium text-primary-foreground uppercase"
          >
            {name.charAt(0)}
          </span>
          <span className="min-w-0 truncate">
            {name}
            {account.plan && <span className="text-(--ui-text-tertiary)"> · {account.plan}</span>}
          </span>
        </button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent align="start" className="w-90 max-w-[calc(100vw-2rem)] p-0" side="top" sideOffset={6}>
        <AccountUsagePanel usage={usage} />
      </PopoverContent>
    </Popover>
  )
}
