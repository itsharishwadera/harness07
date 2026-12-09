import { useAuiState } from '@assistant-ui/react'
import { useStore } from '@nanostores/react'
import type { FC } from 'react'

import { Tip } from '@/components/ui/tooltip'
import { fmtFullDateTime, relativeTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { $displayTimestamps } from '@/store/display-timestamps'
import { $minuteClock } from '@/store/minute-clock'

/** When the message landed, in seconds: a reply counts from its completion.
 *  `createdAt` already carries the row's own timestamp (see
 *  `messageCreatedAt`), falling back to now only for a just-sent message. */
const useMessageTime = (): number | undefined =>
  useAuiState(s => {
    const completedAt = (s.message.metadata?.custom as { timelineCompletedAt?: unknown } | undefined)
      ?.timelineCompletedAt

    const at = typeof completedAt === 'number' ? completedAt : (s.message.createdAt?.getTime() ?? NaN) / 1000

    return Number.isFinite(at) && at > 0 ? at : undefined
  })

/**
 * When a message landed, revealed with its hover actions as Claude Code does:
 * its age ("2 hours ago"), kept current by the minute clock, with the full
 * date in its tip. Visibility belongs to the host's hover group: this paints
 * the label only. Stands down while `display.timestamps` is on, because the
 * transcript already prints every stamp.
 */
export const MessageHoverTime: FC<{ className?: string }> = ({ className }) => {
  const timelineStamps = useStore($displayTimestamps)
  const now = useStore($minuteClock)
  const seconds = useMessageTime()

  if (timelineStamps || seconds === undefined) {
    return null
  }

  const date = new Date(seconds * 1000)

  return (
    <Tip label={<span className="tabular-nums">{fmtFullDateTime.format(date)}</span>} side="top">
      <time
        className={cn(
          'pointer-events-auto cursor-default select-none whitespace-nowrap text-[0.6875rem] leading-5 tabular-nums text-(--ui-text-tertiary)',
          className
        )}
        dateTime={date.toISOString()}
      >
        {relativeTime(date.getTime(), Math.max(now, date.getTime()), undefined, 'long')}
      </time>
    </Tip>
  )
}
