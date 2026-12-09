import { translateNow } from '@/i18n'
import type { ChatMessage } from '@/lib/chat-messages'
import { $gateway } from '@/store/gateway'
import { notifyError } from '@/store/notifications'
import { $messages, setMessages } from '@/store/session'
import { requestForOwnedSession } from '@/store/session-states'

interface MessageChapterResponse {
  row_id: number
  chapter: null | string
}

const failed = () => translateNow('assistant.thread.pinChapterFailed')

/** The longest chapter title the transcript shows; the backend caps it again. */
const TITLE_MAX = 80

/**
 * A reply's default chapter title: its first line of prose, markdown stripped,
 * as Claude Code titles a pinned reply. Empty when the reply has no text.
 */
export function chapterTitleFromText(text: string): string {
  const line =
    text
      .replace(/```[\s\S]*?```/g, ' ')
      .split('\n')
      .map(row =>
        row
          .replace(/^\s{0,3}(#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, '')
          .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
          .replace(/[*_`~]/g, '')
          .trim()
      )
      .find(Boolean) ?? ''

  return line.length <= TITLE_MAX ? line : `${line.slice(0, TITLE_MAX - 1).trimEnd()}…`
}

function writeChapter(messageId: string, chapter: string | undefined, rowId?: number) {
  // A new ChatMessage per change: the runtime caches normalized messages by identity.
  setMessages(messages =>
    messages.map(message => {
      if (message.id !== messageId) {
        return message
      }

      const { chapter: _previous, ...rest } = message

      return { ...rest, ...(chapter ? { chapter } : {}), ...(rowId === undefined ? {} : { rowId }) }
    })
  )
}

/**
 * Pin a reply as a chapter of the transcript (`title`) or unpin it (`null`).
 * Optimistic like a reaction: paints at once, the backend's answer wins, and a
 * refused write rolls back and says why.
 */
export async function setMessageChapter(
  message: Pick<ChatMessage, 'id' | 'role' | 'rowId'>,
  title: null | string,
  sessionId: null | string
): Promise<void> {
  const gateway = $gateway.get()

  if (!sessionId || !gateway) {
    notifyError(new Error(!sessionId ? 'No active session' : 'Gateway not connected'), failed())

    return
  }

  const snapshot = $messages.get().find(m => m.id === message.id)?.chapter

  writeChapter(message.id, title ?? undefined)

  try {
    // The session's owner route, not the ambient gateway (same reason as message.react, #80670).
    const result = await requestForOwnedSession<MessageChapterResponse>(
      sessionId,
      gateway.request.bind(gateway),
      'message.chapter',
      {
        session_id: sessionId,
        ...(message.rowId === undefined ? { newest_role: message.role } : { row_id: message.rowId }),
        title
      }
    )

    writeChapter(message.id, result?.chapter ?? undefined, result?.row_id)
  } catch (err) {
    writeChapter(message.id, snapshot)
    notifyError(err, failed())
  }
}
