import { type FC, useCallback, useEffect, useMemo, useRef } from 'react'

import { useSessionView } from '@/app/chat/session-view'
import { usePaneVisible } from '@/components/pane-shell/pane-visibility'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'
import { triggerHaptic } from '@/lib/haptics'
import { Pin } from '@/lib/icons'
import { useStoreSelector } from '@/lib/use-session-slice'

import { revealMessage, scrollViewportTo } from './reveal-message'
import { ownViewport } from './timeline'

export interface ChapterSourceMessage {
  id: string
  role: string
  rowId?: number
  chapter?: string
}

export interface ThreadChapter {
  /** The pinned reply. */
  id: string
  title: string
  /** The turn the list mounts to show it: the user message that opened it (the list groups by those). */
  turnId: string
  turnRowId?: number
}

/** Pinned replies in transcript order, each with the turn that has to be revealed to reach it. */
export function deriveChapters(messages: readonly ChapterSourceMessage[]): ThreadChapter[] {
  const chapters: ThreadChapter[] = []
  let turn: ChapterSourceMessage | undefined

  for (const message of messages) {
    if (message.role === 'user') {
      turn = message
    } else if (message.chapter) {
      const opener = turn ?? message
      chapters.push({ id: message.id, title: message.chapter, turnId: opener.id, turnRowId: opener.rowId })
    }
  }

  return chapters
}

/**
 * Claude Code's chapter list: once a reply is pinned as a chapter, a "Chapters"
 * menu sits at the transcript's top right and jumps to each one, paging older
 * history in through the same reveal path the timeline rail uses.
 */
export const ThreadChapters: FC = () => (usePaneVisible() ? <ActiveThreadChapters /> : null)

const ActiveThreadChapters: FC = () => {
  const view = useSessionView()
  const copy = useI18n().t.assistant.thread
  const root = useRef<HTMLDivElement>(null)
  const pending = useRef<AbortController | null>(null)
  const frame = useRef(0)

  // Only pinned rows move this signature, so streaming deltas never re-render the menu.
  const signature = useStoreSelector(view.$messages, messages =>
    messages
      .filter(m => m.chapter)
      .map(m => `${m.id}\u0000${m.chapter}`)
      .join('\n')
  )

  // The signature is the change signal; the messages are read only here.
   
  const chapters = useMemo(() => (signature ? deriveChapters(view.$messages.get()) : []), [signature, view])

  const cancel = useCallback(() => {
    pending.current?.abort()
    pending.current = null
    cancelAnimationFrame(frame.current)
  }, [])

  useEffect(() => cancel, [cancel, view])

  const jump = async (chapter: ThreadChapter) => {
    cancel()
    const viewport = ownViewport(root.current)

    if (!viewport) {
      return
    }

    const controller = new AbortController()
    pending.current = controller
    triggerHaptic('selection')

    const revealed = await revealMessage(viewport, { id: chapter.turnId, rowId: chapter.turnRowId }, controller.signal)

    if (!revealed || controller.signal.aborted) {
      return
    }

    const id = CSS.escape(chapter.id)

    const node =
      viewport.querySelector<HTMLElement>(`[data-chapter-id="${id}"]`) ??
      viewport.querySelector<HTMLElement>(`[data-message-id="${id}"]`)

    if (node) {
      scrollViewportTo(viewport, node, controller.signal, next => (frame.current = next))
    }
  }

  if (!chapters.length) {
    return null
  }

  return (
    <div className="absolute top-2 right-4 z-40" data-slot="thread-chapters" ref={root}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            className="h-6 gap-1 rounded-md px-2 text-xs font-normal text-(--ui-text-tertiary) hover:text-foreground"
            type="button"
            variant="ghost"
          >
            <Pin className="size-3" />
            {copy.chapters}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          {chapters.map(chapter => (
            <DropdownMenuItem key={chapter.id} onSelect={() => void jump(chapter)}>
              <span className="truncate">{chapter.title}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
