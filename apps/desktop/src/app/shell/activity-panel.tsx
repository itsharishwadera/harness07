import { compactNumber, type McpServersStatusResult } from '@hermes/shared'
import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useMemo, useState } from 'react'

import { $apiRequestScope } from '@/api/client'
import { fetchRecentArtifacts, openArtifactRecord } from '@/app/artifacts/artifact-actions'
import { Codicon } from '@/components/ui/codicon'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { requestGatewayForAgent } from '@/store/gateway'
import { notifyError } from '@/store/notifications'
import { $activeGatewayProfile, normalizeProfileKey } from '@/store/profile'
import { $currentBranch, $currentCwd, $currentUsage, $gatewayState, $selectedStoredSessionId } from '@/store/session'

const OUTPUTS_SHOWN = 5

/** One file however a transcript spelled its path (`C:\a\b`, `C:/a/b`, escaped backslashes). */
const pathKey = (value: string) => value.replace(/[\\/]+/g, '/').toLowerCase()

/** A collapsible section: Claude Code's 24px header with a 13px title. */
function ActivitySection({ children, meta, title }: { children: ReactNode; meta?: ReactNode; title: string }) {
  const [open, setOpen] = useState(true)

  return (
    <section className="flex flex-col">
      <button
        aria-expanded={open}
        className="flex h-6 items-center gap-1 rounded-[0.375rem] px-1.5 text-left text-[0.8125rem] font-medium text-(--ui-text-secondary) transition-colors hover:text-foreground"
        onClick={() => setOpen(value => !value)}
        type="button"
      >
        <Codicon name={open ? 'chevron-down' : 'chevron-right'} size="0.75rem" />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {meta && <span className="shrink-0 text-xs font-normal text-(--ui-text-tertiary)">{meta}</span>}
      </button>
      {open && <div className="flex flex-col gap-0.5 pt-1 pb-3">{children}</div>}
    </section>
  )
}

function ActivityRow({ children, icon, title }: { children: ReactNode; icon: string; title?: string }) {
  return (
    <div className="flex h-8 items-center gap-2 rounded-[0.5rem] px-2 text-[0.8125rem] text-(--ui-text-secondary)" title={title}>
      <Codicon className="shrink-0 text-(--ui-text-tertiary)" name={icon} size="0.875rem" />
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </div>
  )
}

const leaf = (path: string) => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || path

function EnvironmentSection() {
  const { t } = useI18n()
  const a = t.titlebar.activity
  const state = useStore($gatewayState)
  const cwd = useStore($currentCwd).trim()
  const branch = useStore($currentBranch).trim()

  const status = state === 'open' ? a.statusConnected : state === 'connecting' ? a.statusConnecting : a.statusOffline

  return (
    <ActivitySection title={a.environment}>
      <ActivityRow icon={state === 'open' ? 'pass' : 'circle-large-outline'}>{status}</ActivityRow>
      <ActivityRow icon="repo" title={cwd || undefined}>
        {cwd ? leaf(cwd) : a.noProject}
      </ActivityRow>
      <ActivityRow icon="git-branch">{branch || a.noBranch}</ActivityRow>
    </ActivitySection>
  )
}

function ContextSection() {
  const { t } = useI18n()
  const a = t.titlebar.activity
  const usage = useStore($currentUsage)
  const max = usage.context_max ?? 0
  const used = usage.context_used ?? 0
  const percent = Math.max(0, Math.min(100, Math.round(usage.context_percent ?? 0)))

  return (
    <ActivitySection title={a.context}>
      {max > 0 ? (
        <div className="flex flex-col gap-1.5 px-2">
          <div className="h-1.5 overflow-hidden rounded-full bg-(--ui-control-hover-background)">
            <div className="h-full rounded-full bg-(--ui-accent)" style={{ width: `${percent}%` }} />
          </div>
          <p className="text-xs text-(--ui-text-tertiary)">
            {a.contextUsed(`${usage.context_estimated ? '~' : ''}${compactNumber(used)}`, compactNumber(max), percent)}
          </p>
        </div>
      ) : (
        <p className="px-2 text-xs text-(--ui-text-tertiary)">{a.contextEmpty}</p>
      )}
    </ActivitySection>
  )
}

function ConnectorsSection() {
  const { t } = useI18n()
  const a = t.titlebar.activity
  const state = useStore($gatewayState)
  const profile = normalizeProfileKey(useStore($activeGatewayProfile))
  const connectionId = useStore($apiRequestScope).connectionId

  const query = useQuery({
    enabled: state === 'open',
    queryFn: () =>
      requestGatewayForAgent<McpServersStatusResult>(connectionId, profile, 'mcp.servers.status', {}, 10_000),
    queryKey: ['activity', 'mcp-status', connectionId, profile],
    refetchInterval: 60_000
  })

  const servers = (query.data?.servers ?? []).filter(server => !server.disabled)
  const connected = servers.filter(server => server.connected).length

  return (
    <ActivitySection meta={servers.length > 0 ? a.connected(connected) : undefined} title={a.connectors}>
      {servers.length === 0 ? (
        <p className="px-2 text-xs text-(--ui-text-tertiary)">{a.noConnectors}</p>
      ) : (
        servers.map(server => (
          <ActivityRow icon="plug" key={server.name}>
            <span className="flex items-center gap-2">
              <span
                aria-hidden
                className={cn('size-1.5 shrink-0 rounded-full', server.connected ? 'bg-(--ui-green)' : 'bg-(--ui-text-quaternary)')}
              />
              <span className="truncate">{server.name}</span>
            </span>
          </ActivityRow>
        ))
      )}
    </ActivitySection>
  )
}

function OutputsSection() {
  const { t } = useI18n()
  const a = t.titlebar.activity
  const sessionId = useStore($selectedStoredSessionId)
  const [all, setAll] = useState(false)

  // The palette's and the Artifacts tool's index: one cache for all three.
  const query = useQuery({ queryFn: fetchRecentArtifacts, queryKey: ['command-palette', 'artifacts'], staleTime: 60_000 })

  const files = useMemo(
    () => {
      const seen = new Set<string>()

      // Newest first, so the first spelling of a path is its latest write.
      return (query.data?.artifacts ?? []).filter(item => {
        if (item.sessionId !== sessionId || item.kind === 'link' || seen.has(pathKey(item.value))) {
          return false
        }

        seen.add(pathKey(item.value))

        return true
      })
    },
    [query.data, sessionId]
  )

  const shown = all ? files : files.slice(0, OUTPUTS_SHOWN)

  return (
    <ActivitySection title={a.outputs}>
      {files.length === 0 ? (
        <p className="px-2 text-xs text-(--ui-text-tertiary)">{a.noOutputs}</p>
      ) : (
        <>
          {shown.map(item => (
            <Tip key={item.id} label={item.value}>
              <button
                className="flex h-8 items-center gap-2 rounded-[0.5rem] px-2 text-left text-[0.8125rem] text-(--ui-text-secondary) transition-colors hover:bg-(--ui-control-hover-background) hover:text-foreground"
                onClick={() => void openArtifactRecord(item).catch(error => notifyError(error, t.artifacts.openFailed))}
                type="button"
              >
                <Codicon className="shrink-0 text-(--ui-text-tertiary)" name={item.kind === 'image' ? 'file-media' : 'file'} size="0.875rem" />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              </button>
            </Tip>
          ))}
          {files.length > OUTPUTS_SHOWN && !all && (
            <button
              className="h-7 rounded-[0.5rem] px-2 text-left text-xs text-(--ui-text-tertiary) transition-colors hover:text-foreground"
              onClick={() => setAll(true)}
              type="button"
            >
              {a.showEarlier}
            </button>
          )}
        </>
      )}
    </ActivitySection>
  )
}

/** Claude Code's Activity panel: a 319px column of the session's environment, context, connectors and outputs. */
export function ActivityPanel() {
  const { t } = useI18n()
  const a = t.titlebar.activity

  return (
    <aside
      aria-label={a.title}
      className="flex h-full w-[19.9375rem] shrink-0 flex-col border-l border-(--ui-stroke-tertiary) bg-(--ui-sidebar-surface-background)"
      data-activity-panel=""
    >
      <div className="flex h-11 shrink-0 items-center gap-1 px-3 [-webkit-app-region:drag]">
        {/* No close here: the titlebar's own controls sit over this corner, and its Activity toggle closes it. */}
        <span className="min-w-0 flex-1 truncate text-[0.875rem] font-medium text-foreground">{a.title}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <EnvironmentSection />
        <ContextSection />
        <ConnectorsSection />
        <OutputsSection />
      </div>
    </aside>
  )
}
