import { useAuiState } from '@assistant-ui/react'
import { useStore } from '@nanostores/react'
import type { FC } from 'react'

import { useSessionView } from '@/app/chat/session-view'
import { TooltipIconButton } from '@/components/assistant-ui/tooltip-icon-button'
import { useI18n } from '@/i18n'
import { triggerHaptic } from '@/lib/haptics'
import { Pin } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { chapterTitleFromText, setMessageChapter } from '@/store/chapters'

/** The title a reply is pinned under (`metadata.custom.chapter`), or undefined. */
export const useMessageChapter = (): string | undefined =>
  useAuiState(s => {
    const chapter = (s.message.metadata?.custom as { chapter?: unknown } | undefined)?.chapter

    return typeof chapter === 'string' && chapter ? chapter : undefined
  })

/**
 * The divider a pinned reply opens with: Claude Code marks a chapter in the
 * transcript itself, and the Chapters list jumps to it (`data-chapter-id`).
 */
export const ChapterMarker: FC = () => {
  const chapter = useMessageChapter()
  const messageId = useAuiState(s => s.message.id)

  if (!chapter) {
    return null
  }

  return (
    <div
      className="mb-2 flex min-w-0 items-center gap-1.5 px-(--message-text-indent) text-xs font-medium text-(--ui-text-tertiary)"
      data-chapter-id={messageId}
      data-slot="aui_chapter-marker"
    >
      <Pin className="size-3 shrink-0" />
      <span className="truncate">{chapter}</span>
    </div>
  )
}

/**
 * "Pin as chapter" in a reply's action row. A live reply has no durable row id
 * until the transcript is reloaded; only the newest one can then be addressed
 * (the backend's `newest_role` fallback), so older live replies wait for it.
 */
export const PinChapterButton: FC<{ getMessageText: () => string }> = ({ getMessageText }) => {
  const copy = useI18n().t.assistant.thread
  const chapter = useMessageChapter()
  const messageId = useAuiState(s => s.message.id)
  const rowId = useAuiState(s => (s.message.metadata?.custom as { rowId?: number } | undefined)?.rowId)
  const newest = useAuiState(s => s.thread.messages.findLast(m => m.role === 'assistant')?.id === s.message.id)
  const view = useSessionView()
  const runtimeId = useStore(view.$runtimeId)
  const storedId = useStore(view.$storedId)
  const sessionId = runtimeId ?? storedId ?? null

  const toggle = () => {
    triggerHaptic('selection')
    const title = chapter ? null : chapterTitleFromText(getMessageText()) || copy.pinChapter

    void setMessageChapter({ id: messageId, role: 'assistant', rowId }, title, sessionId)
  }

  return (
    <TooltipIconButton
      aria-pressed={Boolean(chapter)}
      data-slot="aui_pin-chapter"
      disabled={!sessionId || (rowId === undefined && !newest)}
      onClick={toggle}
      tooltip={chapter ? copy.unpinChapter : copy.pinChapter}
    >
      <Pin className={cn('size-3.5', chapter && 'text-foreground')} />
    </TooltipIconButton>
  )
}
