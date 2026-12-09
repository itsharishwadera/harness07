import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { NavigateFunction } from 'react-router'

import { useI18n } from '@/i18n'
import { Clock, FileImage, FileText, type IconComponent, Link2 } from '@/lib/icons'
import { $cronJobs, setCronFocusJobId } from '@/store/cron'
import { notifyError } from '@/store/notifications'

import { fetchRecentArtifacts, openArtifactRecord } from '../artifacts/artifact-actions'
import type { ArtifactKind } from '../artifacts/artifact-utils'
import { CRON_ROUTE, navigateToWorkspacePage } from '../routes'

/** The row shape the palette renders; the fields these sources fill. */
export interface PaletteSourceItem {
  detail?: string
  icon: IconComponent
  id: string
  keywords?: string[]
  label: string
  run?: () => void
}

const ARTIFACT_ICONS: Record<ArtifactKind, IconComponent> = { file: FileText, image: FileImage, link: Link2 }

/** Each scheduled job, opening on its page. The background sync keeps the list current. */
export function useScheduledItems(navigate: NavigateFunction): PaletteSourceItem[] {
  const jobs = useStore($cronJobs)

  return useMemo(
    () =>
      jobs.map(job => ({
        detail: job.schedule_display ?? undefined,
        icon: Clock,
        id: `cron-${job.id}`,
        keywords: ['scheduled', 'cron', 'job', job.prompt ?? '', job.schedule_display ?? ''],
        label: job.name?.trim() || job.prompt?.trim().slice(0, 80) || job.id,
        run: () => {
          setCronFocusJobId(job.id)
          navigateToWorkspacePage(navigate, CRON_ROUTE)
        }
      })),
    [jobs, navigate]
  )
}

/** The Artifacts page's set (recent sessions' transcripts), read only once the
 *  Artifacts type is chosen: indexing reads every one of those transcripts. */
export function useArtifactItems(enabled: boolean): { items: PaletteSourceItem[]; loading: boolean } {
  const { t } = useI18n()

  const query = useQuery({
    enabled,
    queryFn: fetchRecentArtifacts,
    queryKey: ['command-palette', 'artifacts'],
    staleTime: 60_000
  })

  const items = useMemo(
    () =>
      (query.data?.artifacts ?? []).map(artifact => ({
        detail: artifact.sessionTitle,
        icon: ARTIFACT_ICONS[artifact.kind],
        id: `artifact-${artifact.id}`,
        keywords: ['artifact', artifact.kind, artifact.value, artifact.sessionTitle],
        label: artifact.label,
        run: () => void openArtifactRecord(artifact).catch(err => notifyError(err, t.artifacts.openFailed))
      })),
    [query.data, t.artifacts.openFailed]
  )

  return { items, loading: enabled && query.isPending }
}
