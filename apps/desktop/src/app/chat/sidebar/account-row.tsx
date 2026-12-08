import { useStore } from '@nanostores/react'
import { useNavigate } from 'react-router'

import { SETTINGS_ROUTE } from '@/app/routes'
import { AccountUsagePanel, UsageRing, useAccountUsage } from '@/app/shell/account-usage'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'
import { DESKTOP_DOCS_URL } from '@/lib/docs'
import { openExternalLink } from '@/lib/external-link'
import { ArrowUpRight, Book, Globe, HelpCircle, Keyboard, MessageCircle, Settings } from '@/lib/icons'
import { formatCombo } from '@/lib/keybinds/combo'
import { formatPercentUsed } from '@/lib/usage-percent'
import { $bindings, bindingsFor } from '@/store/keybinds'
import { $activeGatewayProfile } from '@/store/profile'

const FEEDBACK_URL = 'https://github.com/itsharishwadera/harness07/issues/new'
const LANGUAGE_PAGE = `${SETTINGS_ROUTE}?tab=config%3Aappearance&page=general`
const SHORTCUTS_PAGE = `${SETTINGS_ROUTE}?tab=keybinds`

/** "harish" from "harish@example.com"; the label itself when it is not an email. */
export function accountShortName(nameOrEmail: string): string {
  return nameOrEmail.split('@', 1)[0] || nameOrEmail
}

/**
 * The rail's foot: who is signed in (the account the next message goes to)
 * and its plan. Opens the profile menu: Settings, plan usage with the account
 * switcher, language, help and feedback.
 */
export function SidebarAccountRow() {
  const { t } = useI18n()
  const copy = t.sidebar.accountMenu
  const usageCopy = t.shell.statusbar.accountUsage
  const navigate = useNavigate()
  const usage = useAccountUsage()
  const profile = useStore($activeGatewayProfile)
  const settingsCombo = bindingsFor('nav.settings', useStore($bindings))[0]
  const account = usage.source ? usage.inUse : undefined

  const full = account ? account.email || account.label || usageCopy.accountN(1) : profile || 'harness07'
  const name = accountShortName(full)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={copy.label}
          className="mb-1 flex h-8 w-full shrink-0 items-center gap-2 rounded-[0.5rem] px-1.5 text-left text-[0.875rem] text-(--ui-text-primary) [-webkit-app-region:no-drag] hover:bg-(--ui-control-hover-background) data-[state=open]:bg-(--ui-control-hover-background)"
          data-slot="sidebar-account-row"
          type="button"
        >
          <span
            aria-hidden
            className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[0.6875rem] font-medium text-primary-foreground uppercase"
          >
            {name.charAt(0)}
          </span>
          <span className="min-w-0 truncate">
            {name}
            {account?.plan && <span className="text-(--ui-text-tertiary)"> · {account.plan}</span>}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-68" side="top" sideOffset={6}>
        <DropdownMenuLabel className="truncate font-normal tracking-normal normal-case">{full}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => navigate(SETTINGS_ROUTE)}>
          <Settings />
          {copy.settings}
          {settingsCombo && <DropdownMenuShortcut>{formatCombo(settingsCombo)}</DropdownMenuShortcut>}
        </DropdownMenuItem>
        {usage.source && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <UsageRing className="size-4 text-(--ui-text-tertiary)" percent={usage.percent} />
              {copy.usage}
              {usage.percent !== null && (
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                  {formatPercentUsed(usage.percent / 100)}
                </span>
              )}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-90 max-w-[calc(100vw-2rem)] p-0">
              <AccountUsagePanel usage={usage} />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        <DropdownMenuItem onSelect={() => navigate(LANGUAGE_PAGE)}>
          <Globe />
          {copy.language}
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <HelpCircle />
            {copy.help}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-56">
            <DropdownMenuItem onSelect={() => openExternalLink(DESKTOP_DOCS_URL)}>
              <Book />
              {copy.docs}
              <ArrowUpRight className="ml-auto" />
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate(SHORTCUTS_PAGE)}>
              <Keyboard />
              {copy.shortcuts}
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => openExternalLink(FEEDBACK_URL)}>
          <MessageCircle />
          {copy.feedback}
          <ArrowUpRight className="ml-auto" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
