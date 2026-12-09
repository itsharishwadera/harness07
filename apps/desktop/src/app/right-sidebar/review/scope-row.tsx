import { useStore } from '@nanostores/react'

import { Codicon } from '@/components/ui/codicon'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import type { HermesReviewScope } from '@/global'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { $reviewScope, clearReviewSelection, refreshReview } from '@/store/review'
import { $currentBranch } from '@/store/session'

function selectScope(id: HermesReviewScope) {
  $reviewScope.set(id)
  clearReviewSelection()
  void refreshReview()
}

/** The diff scope as Claude Code's Changes tab shows it: one 28px picker at the
 *  start of the toolbar row, naming the scope (and the branch, on Branch). */
export function ReviewScopeMenu() {
  const { t } = useI18n()
  const c = t.statusStack.coding
  const scope = useStore($reviewScope)
  const branch = useStore($currentBranch).trim()

  const options: { id: HermesReviewScope; label: string }[] = [
    { id: 'uncommitted', label: c.scopeUncommitted },
    { id: 'branch', label: c.scopeBranch },
    { id: 'lastTurn', label: c.scopeLastTurn }
  ]

  const active = options.find(option => option.id === scope) ?? options[0]!

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={active.label}
          className="flex h-7 min-w-0 shrink items-center gap-1.5 rounded-[0.5rem] px-2 text-[0.8125rem] text-(--ui-text-secondary) transition-colors hover:bg-(--ui-control-hover-background) hover:text-foreground data-[state=open]:bg-(--ui-control-hover-background) [-webkit-app-region:no-drag]"
          data-suppress-pane-reveal-side=""
          type="button"
        >
          <Codicon className="shrink-0" name="git-compare" size="0.875rem" />
          <span className="min-w-0 truncate">
            {active.label}
            {scope === 'branch' && branch && <span className="text-(--ui-text-tertiary)"> → {branch}</span>}
          </span>
          <Codicon className="shrink-0 text-(--ui-text-tertiary)" name="chevron-down" size="0.75rem" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48" sideOffset={6}>
        {options.map(option => (
          <DropdownMenuItem
            className={cn(option.id === scope && 'text-foreground')}
            key={option.id}
            onSelect={() => selectScope(option.id)}
          >
            <span className="min-w-0 flex-1 truncate">{option.label}</span>
            {option.id === scope && <Codicon name="check" size="0.875rem" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
