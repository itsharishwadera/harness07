import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { Codicon } from '@/components/ui/codicon'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { fmtDayTime } from '@/lib/time'
import { notifyError } from '@/store/notifications'

import { fetchRecentArtifacts, openArtifactRecord } from './artifact-actions'
import type { ArtifactRecord } from './artifact-utils'

const KIND_ICON: Record<ArtifactRecord['kind'], string> = { file: 'file', image: 'file-media', link: 'link' }

/** The side panel's Artifacts tool (Claude Code's Artifacts tab): a filter box and
 *  the recent sessions' artifacts, newest first, each opening where it lives. */
export function ArtifactsPanel() {
  const { t } = useI18n()
  const a = t.artifacts
  const [filter, setFilter] = useState('')

  // The palette's Artifacts list reads the same index; share its cache.
  const query = useQuery({ queryFn: fetchRecentArtifacts, queryKey: ['command-palette', 'artifacts'], staleTime: 60_000 })

  const kindLabel: Record<ArtifactRecord['kind'], string> = { file: a.kindFile, image: a.kindImage, link: a.kindLink }

  const shown = useMemo(() => {
    const term = filter.trim().toLowerCase()
    const all = query.data?.artifacts ?? []

    return term
      ? all.filter(item => `${item.label} ${item.value} ${item.sessionTitle}`.toLowerCase().includes(term))
      : all
  }, [filter, query.data])

  return (
    <div className="flex h-full min-h-0 flex-col bg-(--ui-sidebar-surface-background)" data-artifacts-panel="">
      <div className="shrink-0 px-1.5 py-1.5">
        <input
          aria-label={a.search}
          className="h-7 w-full rounded-[0.5rem] border border-(--ui-stroke-tertiary) bg-transparent px-2.5 text-[0.8125rem] text-foreground outline-none placeholder:text-(--ui-text-quaternary) focus-visible:border-(--ui-stroke-secondary)"
          onChange={event => setFilter(event.target.value)}
          placeholder={a.search}
          spellCheck={false}
          type="search"
          value={filter}
        />
      </div>
      {query.isPending ? (
        <p className="px-4 py-6 text-center text-[0.8125rem] text-(--ui-text-tertiary)" role="status">
          {a.indexing}
        </p>
      ) : query.isError ? (
        <p className="px-4 py-6 text-center text-[0.8125rem] text-(--ui-text-tertiary)">{a.failedLoad}</p>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center gap-1 px-6 py-8 text-center">
          <p className="text-[0.875rem] text-(--ui-text-secondary)">{a.noArtifactsTitle}</p>
          <p className="text-[0.8125rem] text-(--ui-text-tertiary)">{a.noArtifactsDesc}</p>
        </div>
      ) : (
        <ul aria-label={t.zones.panelArtifacts} className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
          {shown.map(item => (
            <li key={item.id}>
              <Tip label={item.value}>
                <button
                  className="flex h-7 w-full items-center gap-2 rounded-[0.5rem] px-2 text-left text-[0.875rem] text-(--ui-text-secondary) transition-colors hover:bg-(--ui-control-hover-background) hover:text-foreground"
                  onClick={() => void openArtifactRecord(item).catch(error => notifyError(error, a.openFailed))}
                  type="button"
                >
                  <Codicon className="shrink-0 text-(--ui-text-tertiary)" name={KIND_ICON[item.kind]} size="0.875rem" />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  <span className="shrink-0 text-xs text-(--ui-text-tertiary)">{kindLabel[item.kind]}</span>
                  <span className="w-28 shrink-0 truncate text-right text-xs tabular-nums text-(--ui-text-tertiary)">
                    {fmtDayTime.format(new Date(item.timestamp))}
                  </span>
                </button>
              </Tip>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
