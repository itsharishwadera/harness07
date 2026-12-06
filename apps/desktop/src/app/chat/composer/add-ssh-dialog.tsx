import { useStore } from '@nanostores/react'
import { useId, useState } from 'react'

import { findDuplicateConnection } from '@/app/settings/connections-registry'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { DesktopConnectionTestResult, DesktopRegistryConnectionInput } from '@/global'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { $connectionsRegistry, setConnectionsRegistry } from '@/store/connections'
import { notifyError } from '@/store/notifications'

const INPUT =
  'h-11 w-full rounded-lg border border-transparent bg-(--ui-bg-tertiary) px-3.5 text-[0.9375rem] text-foreground outline-none transition-colors placeholder:text-(--ui-text-tertiary) focus:border-(--color-ring) focus:bg-(--ui-chat-surface-background)'

interface SshForm {
  hermesPath: string
  worktreeRoot: string
  host: string
  keyPath: string
  label: string
  port: string
}

const EMPTY: SshForm = { hermesPath: '', host: '', keyPath: '', label: '', port: '', worktreeRoot: '' }

type SshError = NonNullable<DesktopConnectionTestResult['sshError']>

type TestState = { kind: 'failed'; text: string } | { kind: 'idle' } | { kind: 'ok'; text: string } | { kind: 'running' }

/** `user@host` plus an optional port, in the one composite string the registry parses. */
export function sshHostWithPort(host: string, port: string): string {
  const trimmedHost = host.trim()
  const trimmedPort = port.trim()

  return trimmedPort ? `${trimmedHost.replace(/:\d+$/, '')}:${trimmedPort}` : trimmedHost
}

/** The connection's name when the user left it empty: the host without the user. */
export function sshDefaultLabel(host: string): string {
  const trimmed = host.trim()

  return trimmed.slice(trimmed.lastIndexOf('@') + 1).replace(/:\d+$/, '') || trimmed
}

/**
 * "Add SSH connection", straight from the environment menu: a machine reached
 * over SSH where harness07 runs. Saves into the same connection registry the
 * Gateways settings page edits.
 */
export function AddSshConnectionDialog({ onOpenChange, open }: { onOpenChange: (open: boolean) => void; open: boolean }) {
  const { t } = useI18n()
  const copy = t.composer.environment.ssh
  const registry = useStore($connectionsRegistry)
  const ids = useId()
  const [form, setForm] = useState<SshForm>(EMPTY)
  const [error, setError] = useState<null | string>(null)
  const [saving, setSaving] = useState(false)
  const [test, setTest] = useState<TestState>({ kind: 'idle' })
  // A Test saves the connection first (the test runs against a saved entry);
  // its id makes the final Add an update, and Cancel takes it back out.
  const [testedId, setTestedId] = useState<null | string>(null)
  const bridge = window.hermesDesktop?.connections

  const set = (patch: Partial<SshForm>) => {
    setError(null)
    setTest({ kind: 'idle' })
    setForm(current => ({ ...current, ...patch }))
  }

  const reset = () => {
    setForm(EMPTY)
    setError(null)
    setTest({ kind: 'idle' })
    setTestedId(null)
  }

  const close = (next: boolean) => {
    if (!next) {
      if (testedId && bridge) {
        void bridge
          .remove(testedId)
          .then(result => setConnectionsRegistry(result.registry))
          .catch(() => undefined)
      }

      reset()
    }

    onOpenChange(next)
  }

  const host = sshHostWithPort(form.host, form.port)
  const portValid = !form.port.trim() || /^\d{1,5}$/.test(form.port.trim())
  const canSave = Boolean(bridge && form.host.trim() && portValid && !saving)

  /** Saves (or updates the tested entry); the saved id, or null when it was refused. */
  const persist = async (): Promise<null | string> => {
    if (!bridge) {
      return null
    }

    const dupe = findDuplicateConnection(
      { host, id: testedId, kind: 'ssh', remoteProfile: '', url: '' },
      registry?.connections ?? []
    )

    if (dupe) {
      setError(t.settings.connections.duplicateSsh(dupe.label))

      return null
    }

    const payload: DesktopRegistryConnectionInput = {
      host,
      keyPath: form.keyPath.trim() || undefined,
      kind: 'ssh',
      label: form.label.trim() || sshDefaultLabel(form.host),
      remoteHermesPath: form.hermesPath.trim(),
      worktreeRoot: form.worktreeRoot.trim()
    }

    if (testedId) {
      payload.id = testedId
    }

    const result = await bridge.save(payload)
    setConnectionsRegistry(result.registry)

    return result.registry.connections.find(c => c.id === testedId || (c.kind === 'ssh' && c.label === payload.label))?.id ?? null
  }

  const save = async () => {
    if (!canSave) {
      return
    }

    setSaving(true)

    try {
      if (await persist()) {
        reset()
        onOpenChange(false)
      }
    } catch (err) {
      notifyError(err, t.settings.connections.saveFailed)
    } finally {
      setSaving(false)
    }
  }

  const runTest = async () => {
    if (!bridge || !canSave) {
      return
    }

    setTest({ kind: 'running' })

    try {
      const id = await persist()

      if (!id) {
        setTest({ kind: 'idle' })

        return
      }

      setTestedId(id)
      const result = await bridge.test(id)

      setTest(
        result.ok === true || result.reachable === true
          ? { kind: 'ok', text: testOkText(result, copy.testOk) }
          : { kind: 'failed', text: sshErrorText(result, copy.errors) }
      )
    } catch (err) {
      setTest({ kind: 'failed', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const field = (id: string, label: string, hint: null | string, input: React.ReactNode) => (
    <div className="grid gap-2">
      <label className="text-[0.875rem] font-semibold text-foreground" htmlFor={id}>
        {label}
      </label>
      {input}
      {hint && <p className="text-[0.8125rem] text-(--ui-text-secondary)">{hint}</p>}
    </div>
  )

  return (
    <Dialog onOpenChange={close} open={open}>
      <DialogContent bodyClassName="gap-0 p-0" className="max-w-[32rem] rounded-2xl">
        <form
          className="flex max-h-[min(40rem,calc(100vh-4rem))] flex-col"
          onSubmit={event => {
            event.preventDefault()
            void save()
          }}
        >
          <div className="px-6 pt-6 pb-4">
            <DialogTitle className="text-[1.25rem] font-semibold">{copy.title}</DialogTitle>
            <DialogDescription className="mt-1 text-[0.875rem] text-(--ui-text-secondary)">
              {copy.description}
            </DialogDescription>
          </div>
          <div className="grid min-h-0 gap-5 overflow-y-auto px-6 pb-6">
            {field(
              `${ids}-name`,
              copy.name,
              null,
              <input
                autoFocus
                className={INPUT}
                id={`${ids}-name`}
                onChange={e => set({ label: e.target.value })}
                placeholder={copy.namePlaceholder}
                value={form.label}
              />
            )}
            {field(
              `${ids}-host`,
              copy.host,
              copy.hostHint,
              <input
                autoCapitalize="off"
                autoCorrect="off"
                className={INPUT}
                id={`${ids}-host`}
                onChange={e => set({ host: e.target.value })}
                placeholder="user@hostname"
                spellCheck={false}
                value={form.host}
              />
            )}
            {field(
              `${ids}-port`,
              copy.port,
              portValid ? copy.portHint : copy.portInvalid,
              <input
                className={INPUT}
                id={`${ids}-port`}
                inputMode="numeric"
                onChange={e => set({ port: e.target.value })}
                placeholder="22"
                value={form.port}
              />
            )}
            {field(
              `${ids}-key`,
              copy.key,
              copy.keyHint,
              <input
                autoCapitalize="off"
                autoCorrect="off"
                className={INPUT}
                id={`${ids}-key`}
                onChange={e => set({ keyPath: e.target.value })}
                placeholder="~/.ssh/id_ed25519"
                spellCheck={false}
                value={form.keyPath}
              />
            )}
            <div className="grid justify-items-start gap-2">
              <Button
                disabled={!canSave || test.kind === 'running'}
                onClick={() => void runTest()}
                size="sm"
                type="button"
                variant="secondary"
              >
                {test.kind === 'running' ? copy.testing : copy.test}
              </Button>
              {(test.kind === 'ok' || test.kind === 'failed') && (
                <p
                  className={cn('text-[0.8125rem]', test.kind === 'ok' ? 'text-emerald-600' : 'text-destructive')}
                  role="status"
                >
                  {test.text}
                </p>
              )}
            </div>
            {field(
              `${ids}-hermes`,
              copy.hermesPath,
              copy.hermesPathHint,
              <input
                autoCapitalize="off"
                autoCorrect="off"
                className={INPUT}
                id={`${ids}-hermes`}
                onChange={e => set({ hermesPath: e.target.value })}
                placeholder={copy.hermesPathPlaceholder}
                spellCheck={false}
                value={form.hermesPath}
              />
            )}
            {field(
              `${ids}-worktrees`,
              copy.worktreeRoot,
              copy.worktreeRootHint,
              <input
                autoCapitalize="off"
                autoCorrect="off"
                className={INPUT}
                id={`${ids}-worktrees`}
                onChange={e => set({ worktreeRoot: e.target.value })}
                placeholder={copy.worktreeRootPlaceholder}
                spellCheck={false}
                value={form.worktreeRoot}
              />
            )}
            {error && <p className="text-[0.8125rem] text-destructive">{error}</p>}
            {!bridge && <p className="text-[0.8125rem] text-(--ui-text-secondary)">{copy.unavailable}</p>}
          </div>
          <div className="flex justify-end gap-2 border-t border-(--ui-stroke-primary) px-6 py-4">
            <Button onClick={() => close(false)} type="button" variant="ghost">
              {t.settings.connections.cancel}
            </Button>
            <Button disabled={!canSave} type="submit">
              {saving ? t.settings.connections.saving : copy.submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** "Connected: harness07 1.2 on linux", from what the test learned about the host. */
export function testOkText(result: DesktopConnectionTestResult, ok: (detail: string) => string): string {
  const detail = [result.remoteHermesVersion || result.version, result.remotePlatform].filter(Boolean).join(' · ')

  return ok(detail)
}

/** The reason a test failed, in words, from the SSH error code the main process reports. */
export function sshErrorText(result: DesktopConnectionTestResult, errors: Record<SshError, string>): string {
  const code = result.sshError

  return (code && errors[code]) || result.error || errors.unknown
}
