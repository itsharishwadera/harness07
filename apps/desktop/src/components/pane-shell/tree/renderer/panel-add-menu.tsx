import { Codicon } from '@/components/ui/codicon'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'

import { type PanelAddConfig } from '../panel-menu'
import { noteActiveTreeGroup } from '../store'

/** The tool panel's "+": a menu of what can open here (Browser, Terminal, Files, Changes…). */
export function PanelAddMenu({ config, groupId }: { config: PanelAddConfig; groupId: string }) {
  const { t } = useI18n()
  const items = config.items()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={t.zones.addToPanel}
          className="mx-0.5 grid size-6 shrink-0 place-items-center rounded-[5px] text-(--ui-text-tertiary) transition-colors hover:bg-(--ui-control-hover-background) hover:text-foreground data-[state=open]:bg-(--ui-control-hover-background) data-[state=open]:text-foreground [-webkit-app-region:no-drag]"
          // New tabs land in THIS zone: make it the focused one before the menu acts.
          onPointerDownCapture={() => noteActiveTreeGroup(groupId)}
          type="button"
        >
          <Codicon name="add" size="0.8125rem" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 rounded-xl p-1.5" sideOffset={6}>
        {items.map(item => (
          <DropdownMenuItem className="gap-3 rounded-lg px-2.5 py-2 text-[0.875rem]" key={item.id} onSelect={() => item.run(groupId)}>
            <Codicon className="text-(--ui-text-secondary)" name={item.icon} size="1rem" />
            {item.label}
            {item.shortcut && <DropdownMenuShortcut className="text-[0.75rem] tracking-normal">{item.shortcut}</DropdownMenuShortcut>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
