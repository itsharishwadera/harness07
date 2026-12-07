import { useAuiState } from '@assistant-ui/react'
import { type FC, memo, useMemo } from 'react'

import { StatusPendingIcon } from '@/components/chat/status-pending-icon'
import { Codicon } from '@/components/ui/codicon'
import { GlyphSpinner } from '@/components/ui/glyph-spinner'
import { useI18n } from '@/i18n'
import { partWritesTodos, type TodoItem, todosFromMessageContent, todoTree } from '@/lib/todos'
import { cn } from '@/lib/utils'

/**
 * The agent's task list, drawn in the transcript under the reply that wrote it (harness07; the
 * Claude Code shape): a done step gets a check, the step in progress a spinner, the rest an empty
 * ring. It reads the list from this message's own `todo_list` calls, so it updates live as the
 * agent ticks steps and stays in the transcript afterwards with its final state.
 *
 * Within one turn, only the LAST message that wrote a list draws it: a turn that rewrites its plan
 * across several bubbles shows one card, at the newest list, never a stale copy above it. Earlier
 * turns keep their own cards.
 */

const writesTodos = (content: readonly unknown[]): boolean => content.some(partWritesTodos)

/** This message's newest list as a stable string, or '' when a later message owns the card. */
export function planSignature(
  messages: readonly { content: readonly unknown[]; id: string; role?: string }[],
  messageId: string
) {
  // Runs on every streamed token for every mounted message: almost all of them wrote no list,
  // so answer those from their own content before looking anywhere else.
  const index = messages.findIndex(message => message.id === messageId)

  if (index < 0 || !writesTodos(messages[index]!.content)) {
    return ''
  }

  // Within this turn only: each turn the user sent keeps its own card, like Claude Code.
  for (let later = index + 1; later < messages.length && messages[later]!.role !== 'user'; later += 1) {
    if (writesTodos(messages[later]!.content)) {
      return ''
    }
  }

  const todos = todosFromMessageContent(messages[index]!.content)

  return todos && todos.length > 0 ? JSON.stringify(todos) : ''
}

const DONE_TONE = 'text-emerald-500/85'

function StepGlyph({ live, status }: { live: boolean; status: TodoItem['status'] }) {
  const { t } = useI18n()

  if (status === 'completed') {
    return <Codicon className={DONE_TONE} name="pass-filled" size="0.85rem" />
  }

  if (status === 'cancelled') {
    return <Codicon className="text-muted-foreground/45" name="circle-slash" size="0.85rem" />
  }

  if (status === 'in_progress' && live) {
    return (
      <GlyphSpinner
        ariaLabel={t.statusStack.running}
        className="text-[0.875rem] leading-none text-foreground/80"
        spinner="braille"
      />
    )
  }

  return <StatusPendingIcon />
}

export const TaskPlanCard: FC = memo(function TaskPlanCard() {
  const { t } = useI18n()
  const signature = useAuiState(s => planSignature(s.thread.messages, s.message.id))

  // Live while this reply is still being written, or while the thread runs with it at the tail.
  const live = useAuiState(
    s =>
      s.message.status?.type === 'running' ||
      (s.thread.isRunning && s.thread.messages[s.thread.messages.length - 1]?.id === s.message.id)
  )

  const rows = useMemo(() => (signature ? todoTree(JSON.parse(signature) as TodoItem[]) : []), [signature])

  if (rows.length === 0) {
    return null
  }

  const counted = rows.filter(([todo]) => todo.status !== 'cancelled')
  const done = counted.filter(([todo]) => todo.status === 'completed').length

  return (
    <div
      aria-label={t.statusStack.todos(done, counted.length)}
      className="my-2 ml-(--message-text-indent) max-w-[46rem] rounded-xl border border-(--ui-stroke-secondary) bg-card/40 px-3.5 py-2.5"
      data-slot="aui_task-plan-card"
      role="list"
    >
      {rows.map(([todo, depth]) => {
        const current = todo.status === 'in_progress'

        return (
          <div
            className="flex min-w-0 items-start gap-2.5 py-[0.2rem]"
            data-status={todo.status}
            key={todo.id}
            role="listitem"
            style={depth ? { paddingLeft: `${Math.min(depth, 4) * 1.1}rem` } : undefined}
          >
            <span className="mt-[0.225rem] flex size-[0.95rem] shrink-0 items-center justify-center">
              <StepGlyph live={live} status={todo.status} />
            </span>
            <span
              className={cn(
                'min-w-0 flex-1 text-[0.875rem] leading-[1.4rem]',
                current ? 'font-medium text-foreground' : todo.status === 'pending' ? 'text-foreground/85' : 'text-muted-foreground',
                (todo.status === 'cancelled' || todo.status === 'completed') &&
                  'line-through decoration-muted-foreground/50'
              )}
            >
              {todo.content}
            </span>
          </div>
        )
      })}
    </div>
  )
})
