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

/**
 * The main zone's header while it holds the one chat: its title with a ⌄ that
 * opens the session's menu, in place of a strip with a single tab (Claude
 * Code's session header). A second tab brings the strip back.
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
          trigger: (
            <button
              aria-label={t.zones.tabActions(title)}
              className="flex h-7 max-w-full min-w-0 items-center gap-1 rounded-md px-2 [-webkit-app-region:no-drag] transition-colors hover:bg-(--ui-control-hover-background) data-[state=open]:bg-(--ui-control-hover-background)"
              type="button"
            >
              {text}
              <Codicon className="shrink-0 text-(--ui-text-tertiary)" name="chevron-down" size="0.75rem" />
            </button>
          )
        })
      ) : (
        <span className="flex h-7 min-w-0 items-center px-2">{text}</span>
      )}
    </div>
  )
}
