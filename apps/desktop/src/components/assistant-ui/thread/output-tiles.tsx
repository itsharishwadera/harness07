import { useStore } from '@nanostores/react'
import { type FC, useMemo } from 'react'

import { useSessionView } from '@/app/chat/session-view'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { displayPath } from '@/lib/display-path'
import { normalizeOrLocalPreviewTarget } from '@/lib/local-preview'
import { useLocalImage } from '@/lib/use-local-image'
import { notifyError } from '@/store/notifications'
import { openPreview, renderedHtmlTarget } from '@/store/preview'

import { deriveOutputFiles, type OutputFile } from './output-files'

const TILE_CLASS =
  'flex h-14 w-56 shrink-0 cursor-pointer items-center gap-2.5 overflow-hidden rounded-lg border border-(--ui-stroke-tertiary) bg-(--ui-surface-background) px-2.5 text-left transition-colors hover:bg-(--ui-control-hover-background)'

export function outputSizeLabel(bytes: number): string {
  if (bytes < 1000) {
    return `${bytes} B`
  }

  return bytes < 1_000_000 ? `${(bytes / 1000).toFixed(1)} kB` : `${(bytes / 1_000_000).toFixed(1)} MB`
}

const ImageThumb: FC<{ path: string }> = ({ path }) => {
  const { src } = useLocalImage(path)

  return src ? (
    <img alt="" className="size-10 shrink-0 rounded-md object-cover" draggable={false} src={src} />
  ) : (
    <span aria-hidden className="size-10 shrink-0 rounded-md bg-[color-mix(in_srgb,currentColor_8%,transparent)]" />
  )
}

const TypeBadge: FC<{ badge: string }> = ({ badge }) => (
  <span
    aria-hidden
    className="flex size-10 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,currentColor_7%,transparent)] text-[0.6875rem] font-medium tracking-wide text-(--ui-text-secondary)"
  >
    {badge.slice(0, 4)}
  </span>
)

const OutputTile: FC<{ cwd: string; file: OutputFile }> = ({ cwd, file }) => {
  const { t } = useI18n()

  const open = async () => {
    try {
      const target = await normalizeOrLocalPreviewTarget(file.path, cwd || undefined)

      if (!target) {
        throw new Error(`Could not open ${file.path}`)
      }

      openPreview(renderedHtmlTarget(target))
    } catch (error) {
      notifyError(error, t.preview.unavailable)
    }
  }

  return (
    <Tip label={displayPath(file.path)}>
      <button className={TILE_CLASS} data-output-kind={file.kind} onClick={() => void open()} type="button">
        {file.kind === 'image' && file.badge !== 'SVG' ? <ImageThumb path={file.path} /> : <TypeBadge badge={file.badge} />}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[0.8125rem] text-(--ui-text-primary)">{file.name}</span>
          <span className="truncate text-xs text-(--ui-text-tertiary)">
            {file.size === undefined ? file.badge : `${file.badge} · ${outputSizeLabel(file.size)}`}
          </span>
        </span>
      </button>
    </Tip>
  )
}

/**
 * Claude Code's output tiles: the files a turn produced (a page, an image, a
 * PDF), one tile each under the reply. A click opens the file in the preview
 * pane. Unlike the changed-files card they stay on every turn: they are what
 * the turn made, not a "what just landed" summary.
 */
export const OutputTiles: FC<{ parts: readonly unknown[] }> = ({ parts }) => {
  const files = useMemo(() => deriveOutputFiles(parts), [parts])
  // A relative path resolves against THIS surface's cwd (a tile's worktree).
  const cwd = useStore(useSessionView().$cwd)

  if (files.length === 0) {
    return null
  }

  return (
    <div className="mt-2 flex flex-wrap gap-2" data-slot="aui_output-tiles">
      {files.map(file => (
        <OutputTile cwd={cwd} file={file} key={file.path} />
      ))}
    </div>
  )
}
