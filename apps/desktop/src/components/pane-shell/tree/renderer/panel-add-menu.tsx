import { Fragment } from 'react'

import { Codicon } from '@/components/ui/codicon'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'

import { type PanelAddConfig, type PanelAddItem } from '../panel-menu'
import { noteActiveTreeGroup } from '../store'

/** A rule goes above the first item of each section after the first. */
function startsSection(items: readonly PanelAddItem[], index: number): boolean {
  return index > 0 && (items[index]!.section ?? 0) !== (items[index - 1]!.section ?? 0)
}

/** The tool panel's "+": a menu of what can open here (Browser, Terminal, Files, Changes…). */
export function PanelAddMenu({ config, groupId }: { config: PanelAddConfig; groupId: string }) {
  const { t } = useI18n()
  const items = config.items()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={t.zones.addToPanel}
          className="mx-0.5 grid size-7 shrink-0 place-items-center self-center rounded-[0.5rem] text-(--ui-text-tertiary) transition-colors hover:bg-(--ui-control-hover-background) hover:text-foreground data-[state=open]:bg-(--ui-control-hover-background) data-[state=open]:text-foreground [-webkit-app-region:no-drag]"
          // New tabs land in THIS zone: make it the focused one before the menu acts.
          onPointerDownCapture={() => noteActiveTreeGroup(groupId)}
          type="button"
        >
          <Codicon name="add" size="1rem" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64" sideOffset={6}>
        {items.map((item, index) => (
          <Fragment key={item.id}>
            {startsSection(items, index) && <DropdownMenuSeparator />}
            <DropdownMenuItem onSelect={() => item.run(groupId)}>
              <Codicon className="text-(--ui-text-secondary)" name={item.icon} size="1rem" />
              {item.label}
              {item.shortcut && (
                <DropdownMenuShortcut className="text-[0.6875rem] tracking-normal">{item.shortcut}</DropdownMenuShortcut>
              )}
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** An empty tool zone's body: the same items as the "+" menu, as a centred list of
 *  280px rows with their shortcuts (Claude Code's "Open in the side panel"). */
export function PanelLauncher({ config, groupId }: { config: PanelAddConfig; groupId: string }) {
  const { t } = useI18n()

  return (
    <div className="grid h-full place-items-center overflow-auto p-4">
      <ul aria-label={t.zones.addToPanel} className="flex w-70 max-w-full flex-col gap-1">
        {config.items().map(item => (
          <li key={item.id}>
            <button
              className="flex h-10 w-full items-center gap-3 rounded-[0.625rem] px-4 text-left text-[0.9375rem] text-(--ui-text-secondary) transition-colors hover:bg-(--ui-control-hover-background) hover:text-foreground"
              onClick={() => {
                noteActiveTreeGroup(groupId)
                item.run(groupId)
              }}
              type="button"
            >
              <Codicon className="shrink-0" name={item.icon} size="1rem" />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.shortcut && <kbd className="shrink-0 font-sans text-xs text-(--ui-text-quaternary)">{item.shortcut}</kbd>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
