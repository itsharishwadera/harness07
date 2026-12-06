import { useStore } from '@nanostores/react'
import { type ReactNode, useMemo, useState } from 'react'

import { ActionsMenu } from '@/components/ui/actions-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { selectDesktopPaths } from '@/lib/desktop-fs'
import { displayPath, pathLeaf } from '@/lib/display-path'
import { Check, ChevronDown, FolderOpen, GitBranch, Plus } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { $projectTree, projectRootCwd } from '@/store/projects'
import { $currentBranch, $sessions } from '@/store/session'

import { ApprovalPill } from './approval-pill'
import { EnvironmentGlyph, EnvironmentMenu, useEnvironmentLabel } from './environment-picker'
import { ModelPill } from './model-pill'
import { ReasoningPill } from './reasoning-pill'
import { type BranchMenuProps, useBranchMenu } from './status-stack/coding-row'
import type { ChatBarState } from './types'
import { UsagePill } from './usage-pill'

/** Re-homes the chat in view (or picks the folder a new chat starts in). */
export type ChangeCwd = (cwd: string) => Promise<void>

export interface FolderChoice {
  label: string
  path: string
}

type ProjectLike = Parameters<typeof projectRootCwd>[0] & {
  archived?: boolean
  connectionId?: string
  isNoProject?: boolean
  label: string
}

const RECENT_LIMIT = 6

/** Folders the user already works in: local projects with a root, from the sidebar's own tree. */
export function folderChoices(tree: readonly ProjectLike[]): FolderChoice[] {
  const seen = new Set<string>()
  const choices: FolderChoice[] = []

  for (const project of tree) {
    const path = projectRootCwd(project)

    if (!path || project.archived || project.isNoProject || project.connectionId || seen.has(path)) {
      continue
    }

    seen.add(path)
    choices.push({ label: project.label || pathLeaf(path), path })
  }

  return choices
}

/** Folders recent chats ran in that are not projects already, newest first. */
export function recentFolders(
  sessions: readonly { cwd?: null | string }[],
  known: readonly FolderChoice[],
  limit = RECENT_LIMIT
): FolderChoice[] {
  const seen = new Set(known.map(choice => choice.path))
  const recent: FolderChoice[] = []

  for (const session of sessions) {
    const path = session.cwd?.trim()

    if (!path || seen.has(path)) {
      continue
    }

    seen.add(path)
    recent.push({ label: pathLeaf(path) || path, path })

    if (recent.length >= limit) {
      break
    }
  }

  return recent
}

function useFolderLists() {
  const tree = useStore($projectTree)
  const sessions = useStore($sessions)
  const projects = useMemo(() => folderChoices(tree as readonly ProjectLike[]), [tree])
  const recent = useMemo(() => recentFolders(sessions, projects), [projects, sessions])

  return { projects, recent }
}

/** What the current folder is called: its project's name, else the path's last segment; Home when none. */
function useFolderName(cwd: string): string {
  const home = useI18n().t.sidebar.projects.home
  const { projects } = useFolderLists()

  if (!cwd) {
    return home
  }

  return projects.find(choice => choice.path === cwd)?.label || pathLeaf(cwd) || cwd
}

const MENU_ITEM = 'gap-2.5 rounded-lg px-2.5 py-2 text-[0.875rem]'
const MENU_LABEL = 'px-2.5 pt-2 pb-1 text-[0.75rem] text-(--ui-text-tertiary)'

// Keys the menu itself navigates by; everything else belongs to the search box
// (the menu's typeahead would otherwise steal letters).
const MENU_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'])

function FolderSection({
  choices,
  cwd,
  label,
  onPick
}: {
  choices: FolderChoice[]
  cwd: string
  label: string
  onPick: (path: string) => void
}) {
  if (!choices.length) {
    return null
  }

  return (
    <div role="group">
      <p className={MENU_LABEL}>{label}</p>
      {choices.map(choice => (
        <Tip key={choice.path} label={displayPath(choice.path)} side="right">
          <DropdownMenuItem className={MENU_ITEM} onSelect={() => onPick(choice.path)}>
            <span className="min-w-0 flex-1 truncate">{choice.label}</span>
            {choice.path === cwd && <Check className="size-4 shrink-0 text-primary" />}
          </DropdownMenuItem>
        </Tip>
      ))}
    </div>
  )
}

interface FolderMenuProps {
  align?: 'center' | 'end' | 'start'
  children: ReactNode
  cwd: string
  disabled?: boolean
  matchTrigger?: boolean
  onChangeCwd: ChangeCwd
  side?: 'bottom' | 'top'
}

/** Searchable list of project and recent folders, plus an OS folder picker. */
function FolderMenu({
  align = 'start',
  children,
  cwd,
  disabled,
  matchTrigger,
  onChangeCwd,
  side = 'bottom'
}: FolderMenuProps) {
  const { t } = useI18n()
  const copy = t.composer.workspace
  const { projects, recent } = useFolderLists()
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()

  const matches = (choice: FolderChoice) =>
    !needle || choice.label.toLowerCase().includes(needle) || choice.path.toLowerCase().includes(needle)

  const shownProjects = projects.filter(matches)
  const shownRecent = recent.filter(matches)
  const pick = (path: string) => void onChangeCwd(path)

  const browse = async () => {
    const [dir] = await selectDesktopPaths({
      defaultPath: cwd || undefined,
      directories: true,
      multiple: false,
      title: copy.choose
    })

    if (dir) {
      await onChangeCwd(dir)
    }
  }

  return (
    <DropdownMenu onOpenChange={open => !open && setQuery('')}>
      <DropdownMenuTrigger asChild disabled={disabled}>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className={cn(
          'max-w-[calc(100vw-2rem)] rounded-xl p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.08),0_1px_3px_rgba(0,0,0,0.06)]',
          matchTrigger ? 'w-(--radix-dropdown-menu-trigger-width) min-w-72' : 'w-80'
        )}
        side={side}
        sideOffset={6}
      >
        <input
          autoFocus
          className="mb-1 h-9 w-full rounded-lg bg-transparent px-2.5 text-[0.875rem] text-foreground outline-none placeholder:text-(--ui-text-tertiary)"
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (!MENU_KEYS.has(event.key)) {
              event.stopPropagation()
            }
          }}
          placeholder={copy.search}
          value={query}
        />
        <DropdownMenuSeparator className="-mx-1.5" />
        <div className="max-h-72 overflow-y-auto">
          <FolderSection choices={shownProjects} cwd={cwd} label={t.sidebar.projects.sectionLabel} onPick={pick} />
          <FolderSection choices={shownRecent} cwd={cwd} label={copy.recent} onPick={pick} />
          {!shownProjects.length && !shownRecent.length && (
            <p className="px-2.5 py-2 text-[0.875rem] text-(--ui-text-tertiary)">{copy.none}</p>
          )}
        </div>
        <DropdownMenuSeparator className="-mx-1.5" />
        <DropdownMenuItem className={MENU_ITEM} onSelect={() => void browse()}>
          <Plus className="size-4 shrink-0" />
          {copy.browse}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const UNDER_CHIP =
  'flex h-7 min-w-0 items-center gap-1.5 rounded-lg px-2 text-[0.8125rem] text-(--ui-text-secondary) transition-colors hover:bg-(--ui-control-hover-background) hover:text-foreground disabled:opacity-50 data-[state=open]:bg-(--ui-control-hover-background) data-[state=open]:text-foreground'

interface ComposerUnderBarProps {
  /** The chat's worktree and its branch hand-offs; the chip opens their menu. */
  branch?: BranchMenuProps
  busy: boolean
  /** The chat already exists: its environment is fixed, the chip only shows it. */
  envLocked: boolean
  /** Narrow composer: the model pill shrinks to its glyph and effort folds away. */
  compact: boolean
  cwd: string
  disabled: boolean
  model: ChatBarState['model']
  onChangeCwd?: ChangeCwd
}

/**
 * The strip under the composer: the chat's folder on the left; model, effort
 * and plan usage on the right. Keeps the box itself to the prompt.
 */
export function ComposerUnderBar({
  branch: branchProps,
  busy,
  compact,
  cwd,
  disabled,
  envLocked,
  model,
  onChangeCwd
}: ComposerUnderBarProps) {
  const name = useFolderName(cwd)
  const envName = useEnvironmentLabel()
  const currentBranch = useStore($currentBranch)
  const branchMenu = useBranchMenu(branchProps ?? {})
  const branch = branchMenu?.branchLabel ?? currentBranch

  return (
    <div className="flex w-full min-w-0 items-center justify-between gap-2" data-slot="composer-under-bar">
      <div className="flex min-w-0 items-center gap-0.5">
        <EnvironmentMenu disabled={envLocked || disabled} side="top">
          <button className={cn(UNDER_CHIP, 'disabled:opacity-100')} type="button">
            <EnvironmentGlyph className="shrink-0" />
            <span className="min-w-0 truncate">{envName}</span>
            {!envLocked && <ChevronDown className="size-3 shrink-0 opacity-70" />}
          </button>
        </EnvironmentMenu>
        {onChangeCwd && (
          <FolderMenu cwd={cwd} disabled={busy || disabled} onChangeCwd={onChangeCwd} side="top">
            <button className={UNDER_CHIP} type="button">
              <FolderOpen className="size-3.5 shrink-0" />
              <span className="min-w-0 truncate">{name}</span>
              <ChevronDown className="size-3 shrink-0 opacity-70" />
            </button>
          </FolderMenu>
        )}
        {branch &&
          !compact &&
          (branchMenu && branchProps?.onBranchOff ? (
            <ActionsMenu
              align="start"
              contentClassName="w-60"
              items={branchMenu.renderBranchItems}
              side="top"
            >
              <button className={UNDER_CHIP} disabled={disabled} type="button">
                <GitBranch className="size-3.5 shrink-0" />
                <span className="min-w-0 truncate">{branch}</span>
                <ChevronDown className="size-3 shrink-0 opacity-70" />
              </button>
            </ActionsMenu>
          ) : (
            <span className={cn(UNDER_CHIP, 'pointer-events-none')}>
              <GitBranch className="size-3.5 shrink-0" />
              <span className="min-w-0 truncate">{branch}</span>
            </span>
          ))}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <ModelPill compact={compact} disabled={disabled} model={model} />
        {compact ? null : <ReasoningPill disabled={disabled} model={model} />}
        {compact ? null : <ApprovalPill className={UNDER_CHIP} disabled={disabled} />}
        <UsagePill disabled={disabled} />
      </div>
    </div>
  )
}
