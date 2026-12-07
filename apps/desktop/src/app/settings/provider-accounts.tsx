import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { runInTerminal } from '@/app/right-sidebar/store'
import { Button } from '@/components/ui/button'
import { type CredentialPoolEntry, removeCredentialPoolEntry } from '@/hermes'
import { useI18n } from '@/i18n'
import { Loader2, Plus, Trash2 } from '@/lib/icons'
import { queryClient } from '@/lib/query-client'
import { cn } from '@/lib/utils'
import { confirm } from '@/store/confirm'
import { notify, notifyError } from '@/store/notifications'
import type { OAuthProvider } from '@/types/hermes'

import { credentialPoolQuery, credentialPoolQueryKey, oauthProvidersQueryKey } from './provider-settings-data'

/**
 * The saved accounts behind one connected provider card (harness07): each sign-in or key in the
 * provider's credential pool, with its own remove button, and an "Add another account" that runs
 * the provider's sign-in in the app's terminal. The agent rotates through these by itself when
 * one hits its limit, so this is where several subscriptions of one provider are managed.
 */

const canRunInTerminal = () => typeof window !== 'undefined' && Boolean(window.hermesDesktop?.terminal)

/** The provider's sign-in command, under this app's own command name. */
export const addAccountCommand = (provider: OAuthProvider) => provider.cli_command.replace(/^hermes\s/, 'harness07 ')

const STATUS_TONE: Record<string, string> = {
  dead: 'text-destructive',
  exhausted: 'text-amber-600 dark:text-amber-400'
}

export function ProviderAccounts({
  onLeaveForTerminal,
  profile,
  provider
}: {
  onLeaveForTerminal: () => void
  profile?: string
  provider: OAuthProvider
}) {
  const { t } = useI18n()
  const copy = t.settings.providers
  const pool = useQuery(credentialPoolQuery(profile), queryClient)
  const [removing, setRemoving] = useState<null | string>(null)
  const entries = pool.data?.providers.find(row => row.provider === provider.id)?.entries ?? []
  const name = provider.name
  const command = addAccountCommand(provider)

  const statusLabel = (entry: CredentialPoolEntry) =>
    entry.last_status === 'exhausted' ? copy.accountResting : entry.last_status === 'dead' ? copy.accountSignInAgain : null

  async function remove(entry: CredentialPoolEntry) {
    const ok = await confirm({
      confirmLabel: t.common.remove,
      destructive: true,
      title: copy.accountRemoveConfirm(entry.label, name)
    })

    if (!ok) {
      return
    }

    setRemoving(entry.id)

    try {
      await removeCredentialPoolEntry(provider.id, entry.index, profile)
      notify({ durationMs: 3_000, kind: 'success', title: copy.removedTitle, message: copy.accountRemoved(entry.label) })
    } catch (err) {
      notifyError(err, copy.failedRemove(name))
    } finally {
      setRemoving(null)
      // Indices shift after a removal, and the card's connected state may change with the last one.
      void queryClient.invalidateQueries({ queryKey: credentialPoolQueryKey(profile) })
      void queryClient.invalidateQueries({ queryKey: oauthProvidersQueryKey(profile) })
    }
  }

  function addAccount() {
    // Leave the settings overlay so the terminal pane (chat-only) is visible.
    onLeaveForTerminal()
    runInTerminal(command)
    notify({ kind: 'info', title: copy.addAccount, message: copy.addAccountRunning(name) })
  }

  return (
    <div className="-mt-1 mb-1 ml-3 grid gap-0.5 border-l border-border/70 pl-3" data-slot="provider-accounts">
      {entries.length > 0 && (
        <p className="pt-1 text-[0.6875rem] font-medium text-(--ui-text-tertiary)">{copy.accountsTitle(entries.length)}</p>
      )}
      {entries.map(entry => {
        const status = statusLabel(entry)

        return (
          <div className="group/account flex min-w-0 items-center gap-2 rounded-[6px] px-2 py-1" key={entry.id}>
            <span className="min-w-0 truncate text-xs font-medium text-foreground/90">{entry.label}</span>
            <span className="shrink-0 text-[0.6875rem] text-muted-foreground">
              {entry.auth_type === 'oauth' ? copy.accountSubscription : copy.accountApiKey}
              {entry.token_preview ? ` · ${entry.token_preview}` : ''}
            </span>
            {status && (
              <span className={cn('shrink-0 text-[0.6875rem] font-medium', STATUS_TONE[entry.last_status ?? ''])}>
                {status}
              </span>
            )}
            <Button
              aria-label={copy.accountRemove(entry.label)}
              className="ml-auto opacity-60 group-hover/account:opacity-100"
              disabled={removing !== null}
              onClick={() => void remove(entry)}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              {removing === entry.id ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />}
            </Button>
          </div>
        )
      })}
      {canRunInTerminal() ? (
        <Button
          className="w-fit gap-1.5 px-2 text-xs"
          onClick={addAccount}
          size="inline"
          type="button"
          variant="textStrong"
        >
          <Plus className="size-3" />
          {copy.addAccount}
        </Button>
      ) : (
        <p className="px-2 py-1 text-[0.6875rem] text-muted-foreground">{copy.addAccountCommand(command)}</p>
      )}
      {entries.length > 1 && <p className="px-2 pb-1 text-[0.6875rem] text-muted-foreground/80">{copy.accountsRotate}</p>}
    </div>
  )
}
