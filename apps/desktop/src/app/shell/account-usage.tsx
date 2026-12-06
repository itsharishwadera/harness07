import type { ModelOptionProvider, ModelOptionsResult, ProviderUsageAccount, ProviderUsageWindow } from '@hermes/shared'
import { useStore } from '@nanostores/react'
import { useMutation, useQuery } from '@tanstack/react-query'

import { preferCredentialPoolEntry } from '@/api/config'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { openExternalLink } from '@/lib/external-link'
import { ArrowUpRight } from '@/lib/icons'
import { modelOptionsQueryKey, requestModelOptions } from '@/lib/model-options'
import { queryClient } from '@/lib/query-client'
import { formatPercentUsed } from '@/lib/usage-percent'
import { cn } from '@/lib/utils'
import { $gateway } from '@/store/gateway'
import { $activeGatewayProfile } from '@/store/profile'
import { $currentProvider } from '@/store/session'

// Plan usage for the provider in use, per signed-in account: a ring beside the
// model picker shows the account in line's tightest window; its popover shows
// that account's windows and every other account, with a switch to it.
const REFRESH_MS = 120_000

// The provider's own page with the full usage breakdown ("See all").
const USAGE_PAGES: Record<string, string> = { anthropic: 'https://claude.ai/settings/usage' }

const fmtTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const fmtDayTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', weekday: 'short' })

interface UsageSource {
  accounts: ProviderUsageAccount[] | null
  provider: ModelOptionProvider
  windows: ProviderUsageWindow[]
}

/** The provider whose usage to show: the one in use when it reports usage, else the first that does. */
export function usageSource(providers: readonly ModelOptionProvider[], current: string): null | UsageSource {
  const reports = (p: ModelOptionProvider) => Boolean(p.usage?.accounts?.length || p.usage?.windows?.length)
  const provider = providers.find(p => p.slug === current && reports(p)) ?? providers.find(reports)

  if (!provider) {
    return null
  }

  const accounts = provider.usage?.accounts?.length ? provider.usage.accounts : null

  return { accounts, provider, windows: provider.usage?.windows ?? [] }
}

/** The account the next request goes to; the first usable one when the backend named none. */
export function accountInUse(accounts: readonly ProviderUsageAccount[]): ProviderUsageAccount | undefined {
  return accounts.find(a => a.active) ?? accounts.find(a => a.state !== 'unavailable')
}

/** What the user recognises an account by: the email it signed in with, else its pool label. */
export function accountName(account: ProviderUsageAccount, index: number, fallback: (n: number) => string): string {
  return account.email || account.label || fallback(index + 1)
}

/** Bar colour by how close a window is to its cap: calm, getting close, nearly out. */
export function usageTone(percent: number): 'high' | 'low' | 'mid' {
  return percent >= 90 ? 'high' : percent >= 70 ? 'mid' : 'low'
}

const TONE_BAR = { high: 'bg-red-500', low: 'bg-sky-500', mid: 'bg-amber-500' } as const
const TONE_TEXT = { high: 'text-red-500', low: 'text-sky-500', mid: 'text-amber-500' } as const

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value))
}

/** Highest share used across account-wide windows: the one that stops you first. */
function peakPercent(windows: readonly ProviderUsageWindow[]): null | number {
  const used = windows.filter(w => w.scope !== 'model' && Number.isFinite(w.used_percent)).map(w => w.used_percent)

  return used.length ? clampPercent(Math.max(...used)) : null
}

export interface AccountUsage {
  inUse: ProviderUsageAccount | undefined
  /** The in-use account's tightest window, 0-100; null when nothing is measured yet. */
  percent: null | number
  prefer: (account: ProviderUsageAccount) => void
  preferError: boolean
  preferPending: boolean
  source: null | UsageSource
}

/** Plan usage of the provider in use, refreshed every two minutes while something shows it. */
export function useAccountUsage(enabled = true): AccountUsage {
  const gateway = useStore($gateway)
  const profile = useStore($activeGatewayProfile)
  const currentProvider = useStore($currentProvider)

  const query = useQuery<ModelOptionsResult>(
    {
      enabled: enabled && Boolean(gateway),
      queryFn: () => requestModelOptions({ gateway: gateway || undefined, profile }),
      queryKey: modelOptionsQueryKey(profile),
      refetchInterval: REFRESH_MS
    },
    // The app's one client, passed in: this also renders where no provider wraps it.
    queryClient
  )

  const mutation = useMutation(
    {
      mutationFn: ({ credentialId, provider }: { credentialId: string; provider: string }) =>
        preferCredentialPoolEntry(provider, credentialId, profile),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['model-options'] })
    },
    queryClient
  )

  const source = usageSource(query.data?.providers ?? [], currentProvider)
  const inUse = source?.accounts ? accountInUse(source.accounts) : undefined
  const percent = source ? peakPercent(inUse ? (inUse.windows ?? []) : source.windows) : null

  const prefer = (account: ProviderUsageAccount) => {
    if (source && account.credential_id) {
      mutation.mutate({ credentialId: account.credential_id, provider: source.provider.slug })
    }
  }

  return { inUse, percent, prefer, preferError: mutation.isError, preferPending: mutation.isPending, source }
}

export function UsageRing({ className, percent }: { className?: string; percent: null | number }) {
  const r = 5.5
  const circumference = 2 * Math.PI * r
  const used = percent ?? 0
  const filled = (used / 100) * circumference

  return (
    <svg aria-hidden className={cn('size-3.5 -rotate-90', className)} viewBox="0 0 14 14">
      <circle className="stroke-current opacity-25" cx="7" cy="7" fill="none" r={r} strokeWidth="1.75" />
      {percent !== null && (
        <circle
          className={cn('stroke-current', TONE_TEXT[usageTone(used)])}
          cx="7"
          cy="7"
          fill="none"
          r={r}
          strokeDasharray={`${filled} ${circumference}`}
          strokeLinecap="round"
          strokeWidth="1.75"
        />
      )}
    </svg>
  )
}

/** "Resets at 3:40 PM" today, "Resets Sun 7:30 PM" on a later day. */
function resetText(resetMs: number, copy: { resets: (when: string) => string; resetsAt: (time: string) => string }) {
  const sameDay = new Date(resetMs).toDateString() === new Date().toDateString()

  return sameDay ? copy.resetsAt(fmtTime.format(resetMs)) : copy.resets(fmtDayTime.format(resetMs))
}

function WindowRow({ window }: { window: ProviderUsageWindow }) {
  const { t } = useI18n()
  const copy = t.shell.statusbar.accountUsage
  const percent = clampPercent(window.used_percent)
  const resetMs = window.resets_at ? Date.parse(window.resets_at) : NaN

  return (
    <div className="grid gap-1.5" data-slot="account-usage-window">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-foreground">{copy.windowLabels[window.label] ?? window.label}</span>
        <span className="shrink-0 text-muted-foreground">
          {Number.isFinite(resetMs) && <span className="mr-2">{resetText(resetMs, copy)}</span>}
          <span className="tabular-nums">{formatPercentUsed(percent / 100)}</span>
        </span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-(--ui-bg-tertiary)">
        <div
          className={cn('h-full rounded-full transition-[width] duration-500', TONE_BAR[usageTone(percent)])}
          style={{ width: `${Math.max(1, percent)}%` }}
        />
      </div>
    </div>
  )
}

interface AccountRowProps {
  account: ProviderUsageAccount
  index: number
  onUse?: () => void
  switching: boolean
}

function AccountRow({ account, index, onUse, switching }: AccountRowProps) {
  const { t } = useI18n()
  const copy = t.shell.statusbar.accountUsage
  const peak = peakPercent(account.windows ?? [])
  const name = accountName(account, index, copy.accountN)

  const note =
    account.state === 'unavailable' ? copy.signInAgain : peak === null ? copy.notKnownYet : formatPercentUsed(peak / 100)

  return (
    <div className="flex min-w-0 items-center gap-2.5 py-1" data-slot="account-usage-account">
      <UsageRing className="shrink-0 text-muted-foreground" percent={peak} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-foreground" title={name}>
          {name}
        </p>
        <p className="truncate text-[0.6875rem] text-muted-foreground">
          {[account.plan, note].filter(Boolean).join(' · ')}
        </p>
      </div>
      {onUse && (
        <Button className="shrink-0" disabled={switching} onClick={onUse} size="xs" variant="outline">
          {copy.switchTo}
        </Button>
      )}
    </div>
  )
}

/** "Plan usage limits" popover body: the account in use, then every other account with a switch. */
export function AccountUsagePanel({ usage }: { usage: AccountUsage }) {
  const { t } = useI18n()
  const copy = t.shell.statusbar.accountUsage
  const { inUse, source } = usage

  if (!source) {
    return null
  }

  const accounts = source.accounts ?? []
  const windows = inUse ? (inUse.windows ?? []) : source.windows
  const seeAll = USAGE_PAGES[source.provider.slug]
  const others = accounts.filter(a => a !== inUse)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5 p-4 text-[0.8125rem]" data-slot="account-usage-panel">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <p className="min-w-0 truncate text-muted-foreground">
          {inUse?.plan ? `${copy.title} · ${inUse.plan}` : copy.title}
        </p>
        {seeAll && (
          <button
            className="flex shrink-0 items-center gap-0.5 text-foreground hover:underline"
            onClick={() => openExternalLink(seeAll)}
            type="button"
          >
            {copy.seeAll}
            <ArrowUpRight className="size-3.5" />
          </button>
        )}
      </div>

      {inUse && accounts.length > 1 && (
        <p className="-mt-2 truncate text-[0.75rem] text-muted-foreground">
          {accountName(inUse, accounts.indexOf(inUse), copy.accountN)}
        </p>
      )}

      {windows.length > 0 ? (
        windows.map(w => <WindowRow key={w.label} window={w} />)
      ) : (
        <p className="text-muted-foreground">{inUse?.state === 'unavailable' ? copy.signInAgain : copy.notKnownYet}</p>
      )}

      {others.length > 0 && (
        <div className="grid gap-0.5 border-t border-border/60 pt-3">
          <p className="pb-1 text-[0.6875rem] font-medium tracking-wide text-muted-foreground uppercase">
            {copy.otherAccounts}
          </p>
          {others.map(account => (
            <AccountRow
              account={account}
              index={accounts.indexOf(account)}
              key={account.id}
              onUse={account.credential_id && account.state !== 'unavailable' ? () => usage.prefer(account) : undefined}
              switching={usage.preferPending}
            />
          ))}
          <p className="pt-1 text-[0.6875rem] text-muted-foreground">
            {usage.preferError ? copy.switchFailed : copy.switchNote}
          </p>
        </div>
      )}
    </div>
  )
}
