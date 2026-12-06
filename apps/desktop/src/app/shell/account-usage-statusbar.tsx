import type { ModelOptionProvider, ModelOptionsResult, ProviderUsageAccount, ProviderUsageWindow } from '@hermes/shared'
import { useStore } from '@nanostores/react'
import { useMutation, useQuery } from '@tanstack/react-query'

import { preferCredentialPoolEntry } from '@/api/config'
import type { StatusbarItem } from '@/app/shell/statusbar-controls'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { modelOptionsQueryKey, requestModelOptions } from '@/lib/model-options'
import { queryClient } from '@/lib/query-client'
import { formatPercentUsed } from '@/lib/usage-percent'
import { cn } from '@/lib/utils'
import { $gateway } from '@/store/gateway'
import { $activeGatewayProfile } from '@/store/profile'
import { $currentProvider } from '@/store/session'
import { $statusbarHiddenIds } from '@/store/statusbar-prefs'

// Plan usage for the provider in use, per signed-in account: the bar shows the
// account in line's tightest window as a ring, the popover lists every account
// with its windows and lets the user pick which one the next request uses.
const ITEM_ID = 'account-usage'
const REFRESH_MS = 120_000

const fmtReset = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', weekday: 'short' })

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

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value))
}

/** Highest share used across account-wide windows: the one that stops you first. */
function peakPercent(windows: readonly ProviderUsageWindow[]): null | number {
  const used = windows.filter(w => w.scope !== 'model' && Number.isFinite(w.used_percent)).map(w => w.used_percent)

  return used.length ? clampPercent(Math.max(...used)) : null
}

function UsageRing({ percent }: { percent: null | number }) {
  const r = 5
  const circumference = 2 * Math.PI * r
  const filled = ((percent ?? 0) / 100) * circumference

  return (
    <svg aria-hidden className="size-3 -rotate-90" viewBox="0 0 14 14">
      <circle className="stroke-current opacity-30" cx="7" cy="7" fill="none" r={r} strokeWidth="2" />
      <circle
        className={cn('stroke-current', (percent ?? 0) >= 90 && 'text-destructive')}
        cx="7"
        cy="7"
        fill="none"
        r={r}
        strokeDasharray={`${filled} ${circumference}`}
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  )
}

function WindowRow({ window }: { window: ProviderUsageWindow }) {
  const { t } = useI18n()
  const copy = t.shell.statusbar.accountUsage
  const percent = clampPercent(window.used_percent)
  const resetMs = window.resets_at ? Date.parse(window.resets_at) : NaN
  const label = copy.windowLabels[window.label] ?? window.label

  return (
    <div className="grid gap-1" data-slot="account-usage-window">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-foreground">{label}</p>
          {Number.isFinite(resetMs) && (
            <p className="truncate text-[0.6875rem] text-muted-foreground">{copy.resets(fmtReset.format(resetMs))}</p>
          )}
        </div>
        <span className="shrink-0 tabular-nums text-muted-foreground">{formatPercentUsed(percent / 100)}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-(--ui-bg-tertiary)">
        <div
          className={cn('h-full rounded-full transition-[width] duration-500', percent >= 90 ? 'bg-destructive' : 'bg-primary')}
          style={{ width: `${Math.max(1, percent)}%` }}
        />
      </div>
    </div>
  )
}

interface AccountSectionProps {
  account: ProviderUsageAccount
  inUse: boolean
  index: number
  onUse?: () => void
  switching: boolean
}

function AccountSection({ account, inUse, index, onUse, switching }: AccountSectionProps) {
  const { t } = useI18n()
  const copy = t.shell.statusbar.accountUsage
  const windows = account.windows ?? []

  const note =
    account.state === 'unavailable'
      ? copy.signInAgain
      : account.state === 'unknown' || windows.length === 0
        ? copy.notKnownYet
        : null

  return (
    <section
      className={cn('grid gap-2.5 rounded-lg border p-2.5', inUse ? 'border-primary/50 bg-primary/5' : 'border-border/60')}
      data-slot="account-usage-account"
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground" title={accountName(account, index, copy.accountN)}>
            {accountName(account, index, copy.accountN)}
          </p>
          {account.plan && <p className="truncate text-[0.6875rem] text-muted-foreground">{account.plan}</p>}
        </div>
        {inUse ? (
          <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[0.625rem] font-medium text-primary">
            {copy.inUse}
          </span>
        ) : onUse ? (
          <Button disabled={switching} onClick={onUse} size="xs" variant="outline">
            {copy.useThisAccount}
          </Button>
        ) : null}
      </div>
      {windows.map(w => (
        <WindowRow key={w.label} window={w} />
      ))}
      {note && <p className="text-[0.6875rem] text-muted-foreground">{note}</p>}
    </section>
  )
}

export function useAccountUsageStatusbarItem(): StatusbarItem {
  const { t } = useI18n()
  const copy = t.shell.statusbar.accountUsage
  const gateway = useStore($gateway)
  const profile = useStore($activeGatewayProfile)
  const currentProvider = useStore($currentProvider)
  const shown = !useStore($statusbarHiddenIds).includes(ITEM_ID)

  const query = useQuery<ModelOptionsResult>({
    enabled: shown && Boolean(gateway),
    queryFn: () => requestModelOptions({ gateway: gateway || undefined, profile }),
    queryKey: modelOptionsQueryKey(profile),
    refetchInterval: REFRESH_MS
  },
  // The app's one client, passed in: the bar also renders where no provider wraps it.
  queryClient)

  const prefer = useMutation({
    mutationFn: ({ credentialId, provider }: { credentialId: string; provider: string }) =>
      preferCredentialPoolEntry(provider, credentialId, profile),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['model-options'] })
  },
  queryClient)

  const source = usageSource(query.data?.providers ?? [], currentProvider)
  const inUse = source?.accounts ? accountInUse(source.accounts) : undefined
  const percent = source ? peakPercent(inUse ? (inUse.windows ?? []) : source.windows) : null

  return {
    hidden: !source,
    icon: <UsageRing percent={percent} />,
    id: ITEM_ID,
    label: percent === null ? undefined : formatPercentUsed(percent / 100),
    menuAlign: 'end',
    menuClassName: 'w-80 p-0',
    menuContent: source ? (
      <div
        className="grid max-h-[70vh] grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto p-3 text-[0.75rem]"
        data-slot="account-usage-panel"
      >
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          <p className="shrink-0 font-medium text-foreground">{copy.title}</p>
          <span className="min-w-0 truncate text-[0.6875rem] text-muted-foreground">{source.provider.name}</span>
        </div>
        {source.accounts ? (
          <>
            {source.accounts.map((account, index) => {
              const credentialId = account.credential_id

              return (
                <AccountSection
                  account={account}
                  index={index}
                  inUse={account === inUse}
                  key={account.id}
                  onUse={
                    credentialId && account.state !== 'unavailable'
                      ? () => prefer.mutate({ credentialId, provider: source.provider.slug })
                      : undefined
                  }
                  switching={prefer.isPending}
                />
              )
            })}
            <p className="text-[0.6875rem] text-muted-foreground">
              {prefer.isError ? copy.switchFailed : copy.switchNote}
            </p>
          </>
        ) : (
          source.windows.map(w => <WindowRow key={w.label} window={w} />)
        )}
      </div>
    ) : null,
    title: copy.title,
    toggleLabel: copy.toggle,
    variant: 'menu'
  }
}
