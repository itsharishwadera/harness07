import { type ReactNode, useState } from 'react'

import { Codicon } from '@/components/ui/codicon'
import { useI18n } from '@/i18n'

import type { TabActionsMenu } from './track-model'

interface SessionTitleHeaderProps {
  /** The session's menu (rename, pin, archive…); none on a fresh draft. */
  actions?: TabActionsMenu
  label: ReactNode
  title: string
}

// Claude Code's header controls: 28px, 8px corners, a grey wash on hover and while open.
const HEADER_BUTTON =
  'flex h-7 shrink-0 items-center rounded-[0.5rem] [-webkit-app-region:no-drag] transition-colors hover:bg-(--ui-control-hover-background) data-[state=open]:bg-(--ui-control-hover-background)'

/**
 * The main zone's header while it holds the one chat, as Claude Code's: the
 * title, which renames the session, then a ⋯ that opens its menu. A second tab
 * brings the strip back.
 */
export function SessionTitleHeader({ actions, label, title }: SessionTitleHeaderProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)

  const text = <span className="min-w-0 truncate text-[0.875rem] font-medium text-foreground">{label}</span>

  return (
    <div
      className="flex min-w-0 flex-1 items-center px-2"
      data-slot="session-title-header"
      onPointerDown={event => event.stopPropagation()}
    >
      {actions ? (
        actions({
          onOpenChange: setOpen,
          open,
          renameTrigger: (
            <button
              aria-label={t.zones.renameSessionTitle(title)}
              className={`${HEADER_BUTTON} max-w-full min-w-0 px-[0.5625rem]`}
              type="button"
            >
              {text}
            </button>
          ),
          trigger: (
            <button
              aria-label={t.zones.tabActions(title)}
              className={`${HEADER_BUTTON} w-7 justify-center text-(--ui-text-secondary) hover:text-foreground`}
              type="button"
            >
              <Codicon name="ellipsis" size="1rem" />
            </button>
          )
        })
      ) : (
        <span className="flex h-7 min-w-0 items-center px-[0.5625rem]">{text}</span>
      )}
    </div>
  )
}
