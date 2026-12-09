import { useStore } from '@nanostores/react'
import { useEffect, useMemo, useState } from 'react'

import { SessionActionsMenu } from '@/app/chat/sidebar/session-actions-menu'
import { Codicon } from '@/components/ui/codicon'
import { useI18n } from '@/i18n'
import { sessionTitle } from '@/lib/chat-runtime'
import { relativeTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { $pinnedSessionIds, pinSession, unpinSession } from '@/store/layout'
import { $minuteClock } from '@/store/minute-clock'
import { $sessions, sessionPinId } from '@/store/session'
import { $archivedSessions, $archivedSessionsLoading, loadArchivedSessions } from '@/store/sidebar-archive'
import type { SessionInfo } from '@/types/hermes'

type SessionsTab = 'active' | 'archived'

export interface SessionsViewProps {
  onArchiveSession: (sessionId: string, session?: SessionInfo) => void
  onBranchSession: (sessionId: string) => void
  onDeleteSession: (sessionId: string) => void
  onNewSession: () => void
  onResumeSession: (sessionId: string, session?: SessionInfo) => void
}

const leaf = (path: string) => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || path

/** The folder a session ran in, by its repo when it has one. */
const sessionPlace = (session: SessionInfo) => leaf(session.git_repo_root || session.cwd || '')

/**
 * Claude Code's Sessions page: every session in one list, Active or Archived,
 * with a search box and New session above 52px rows (title, folder, age, ⋯).
 * The rows reuse the sidebar's session menu, so every verb behaves as it does there.
 */
export function SessionsView({
  onArchiveSession,
  onBranchSession,
  onDeleteSession,
  onNewSession,
  onResumeSession
}: SessionsViewProps) {
  const { t } = useI18n()
  const s = t.sidebar.sessionsPage
  const [tab, setTab] = useState<SessionsTab>('active')
  const [query, setQuery] = useState('')
  const active = useStore($sessions)
  const archived = useStore($archivedSessions)
  const archivedLoading = useStore($archivedSessionsLoading)
  const pinnedIds = useStore($pinnedSessionIds)
  const now = useStore($minuteClock)

  useEffect(() => {
    if (tab === 'archived') {
      void loadArchivedSessions()
    }
  }, [tab])

  const rows = useMemo(() => {
    const source = tab === 'archived' ? archived : active.filter(session => !session.archived)
    const term = query.trim().toLowerCase()
    const sorted = [...source].sort((left, right) => (right.last_active || 0) - (left.last_active || 0))

    return term
      ? sorted.filter(session => `${sessionTitle(session)} ${session.cwd ?? ''}`.toLowerCase().includes(term))
      : sorted
  }, [active, archived, query, tab])

  const tabs: { id: SessionsTab; label: string }[] = [
    { id: 'active', label: s.active },
    { id: 'archived', label: s.archived }
  ]

  return (
    <div className="h-full overflow-y-auto bg-(--ui-editor-surface-background)" data-sessions-page="">
      <div className="mx-auto flex w-full max-w-[48rem] flex-col gap-4 px-8 pt-16 pb-10">
        <h1 className="text-2xl font-medium text-foreground">{s.title}</h1>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1" role="tablist">
            {tabs.map(item => (
              <button
                aria-selected={tab === item.id}
                className={cn(
                  'h-7 rounded-[0.5rem] px-2.5 text-[0.875rem] transition-colors',
                  tab === item.id
                    ? 'bg-(--ui-control-active-background) text-foreground'
                    : 'text-(--ui-text-tertiary) hover:text-foreground'
                )}
                key={item.id}
                onClick={() => setTab(item.id)}
                role="tab"
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex-1" />
          <input
            aria-label={s.search}
            className="h-7 w-56 rounded-[0.5rem] border border-(--ui-stroke-tertiary) bg-transparent px-2.5 text-[0.8125rem] text-foreground outline-none placeholder:text-(--ui-text-quaternary) focus-visible:border-(--ui-stroke-secondary)"
            onChange={event => setQuery(event.target.value)}
            placeholder={s.search}
            spellCheck={false}
            type="search"
            value={query}
          />
          <button
            className="flex h-7 items-center gap-1.5 rounded-[0.5rem] bg-foreground px-2.5 text-[0.8125rem] font-medium text-background transition-opacity hover:opacity-90"
            onClick={onNewSession}
            type="button"
          >
            <Codicon name="add" size="0.875rem" />
            {s.newSession}
          </button>
        </div>

        {rows.length === 0 ? (
          <p className="py-10 text-center text-[0.8125rem] text-(--ui-text-tertiary)">
            {tab === 'archived' && archivedLoading ? s.loading : query.trim() ? s.noMatches : s.empty}
          </p>
        ) : (
          <ul aria-label={s.title} className="flex flex-col">
            {rows.map(session => {
              const title = sessionTitle(session)
              const place = sessionPlace(session)
              const pinId = sessionPinId(session)
              const pinned = pinnedIds.includes(pinId)

              return (
                <li className="group relative flex h-13 items-center rounded-[0.625rem] hover:bg-(--ui-control-hover-background)" key={session.id}>
                  <button
                    className="flex h-full min-w-0 flex-1 flex-col justify-center gap-0.5 px-3 text-left"
                    onClick={() => onResumeSession(session.id, session)}
                    type="button"
                  >
                    <span className="truncate text-[0.875rem] text-foreground">{title}</span>
                    <span className="flex min-w-0 items-center gap-1.5 text-xs text-(--ui-text-tertiary)">
                      {place && <span className="truncate">{place}</span>}
                      {place && <span aria-hidden>·</span>}
                      <span className="shrink-0">
                        {relativeTime((session.last_active || session.started_at) * 1000, now, undefined, 'long')}
                      </span>
                    </span>
                  </button>
                  <div className="shrink-0 pr-2">
                    <SessionActionsMenu
                      archived={tab === 'archived'}
                      onArchive={() => onArchiveSession(session.id, session)}
                      onBranch={() => onBranchSession(session.id)}
                      onDelete={() => onDeleteSession(session.id)}
                      onPin={tab === 'archived' ? undefined : () => (pinned ? unpinSession(pinId) : pinSession(pinId))}
                      pinned={pinned}
                      profile={session.profile}
                      sessionId={session.id}
                      title={title}
                    >
                      <button
                        aria-label={t.sidebar.row.sessionActions}
                        className="grid size-7 place-items-center rounded-[0.5rem] text-(--ui-text-tertiary) opacity-0 transition-colors group-hover:opacity-100 hover:bg-(--ui-control-active-background) hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100"
                        type="button"
                      >
                        <Codicon name="ellipsis" size="0.875rem" />
                      </button>
                    </SessionActionsMenu>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
