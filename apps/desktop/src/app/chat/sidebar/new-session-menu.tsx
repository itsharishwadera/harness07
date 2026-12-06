import { useStore } from '@nanostores/react'
import { useMemo } from 'react'

import { folderChoices } from '@/app/chat/composer/workspace-picker'
import { Codicon } from '@/components/ui/codicon'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'
import { selectDesktopPaths } from '@/lib/desktop-fs'
import { ChevronRight, FolderOpen, Plus } from '@/lib/icons'
import { $projectTree } from '@/store/projects'
import type { SplitDir } from '@/store/session-states'

import { DROPDOWN_SPLIT_KIT, SplitSubmenu } from './split-submenu'

const RECENT_FOLDERS = 5

const ITEM = 'gap-2.5 rounded-lg px-2.5 py-1.5 text-[0.875rem]'

interface NewSessionMenuProps {
  onNewSessionIn: (path: null | string) => void
  onSplit: (dir: SplitDir) => void
}

/**
 * The "›" at the end of the sidebar's New session row: where the new chat
 * starts (Home, a folder you work in, any folder on disk) or a split for it.
 */
export function NewSessionMenu({ onNewSessionIn, onSplit }: NewSessionMenuProps) {
  const { t } = useI18n()
  const s = t.sidebar
  const tree = useStore($projectTree)

  const folders = useMemo(
    () => folderChoices(tree as Parameters<typeof folderChoices>[0]).slice(0, RECENT_FOLDERS),
    [tree]
  )

  const chooseFolder = async () => {
    const [dir] = await selectDesktopPaths({ directories: true, multiple: false, title: s.newSessionMenu.chooseFolder })

    if (dir) {
      onNewSessionIn(dir)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={s.newSessionMenu.label}
          className="absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded-md text-(--ui-text-tertiary) opacity-0 transition-opacity [-webkit-app-region:no-drag] group-hover/new-session:opacity-100 hover:bg-(--ui-control-active-background) hover:text-foreground focus-visible:opacity-100 data-[state=open]:bg-(--ui-control-active-background) data-[state=open]:text-foreground data-[state=open]:opacity-100"
          data-slot="new-session-menu"
          type="button"
        >
          <ChevronRight className="size-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-64 rounded-xl p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.08),0_1px_3px_rgba(0,0,0,0.06)]"
        side="right"
        sideOffset={8}
      >
        <p className="px-2.5 pt-1.5 pb-1 text-[0.75rem] text-(--ui-text-tertiary)">{s.newSessionMenu.startIn}</p>
        <DropdownMenuItem className={ITEM} onSelect={() => onNewSessionIn(null)}>
          <Codicon className="shrink-0" name="home" size="1rem" />
          {s.projects.home}
        </DropdownMenuItem>
        {folders.map(folder => (
          <DropdownMenuItem className={ITEM} key={folder.path} onSelect={() => onNewSessionIn(folder.path)}>
            <FolderOpen className="size-4 shrink-0" />
            <span className="min-w-0 truncate">{folder.label}</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem className={ITEM} onSelect={() => void chooseFolder()}>
          <Plus className="size-4 shrink-0" />
          {s.newSessionMenu.chooseFolder}
        </DropdownMenuItem>
        <DropdownMenuSeparator className="-mx-1.5" />
        <SplitSubmenu kit={DROPDOWN_SPLIT_KIT} label={s.row.openInSplit} onSplit={onSplit} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
