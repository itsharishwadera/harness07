import { cn } from '@/lib/utils'

import type { OverlayNavGroup, OverlayNavLink } from '../overlays/overlay-split-layout'

function SubpageTabs({ links }: { links: OverlayNavLink[] }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1 px-2" role="tablist">
      {links.map(link => (
        <button
          aria-selected={link.active}
          className={cn(
            'h-7 rounded-[0.5rem] px-2.5 text-[0.8125rem] transition-colors',
            link.active
              ? 'bg-(--ui-control-active-background) text-foreground'
              : 'text-(--ui-text-tertiary) hover:bg-(--chrome-action-hover) hover:text-foreground'
          )}
          data-tour={`nav-${link.id}`}
          key={link.id}
          onClick={link.onSelect}
          role="tab"
          type="button"
        >
          {link.label}
        </button>
      ))}
    </div>
  )
}

/** The open section's title, then its sub-pages as tabs: the rail is flat, as in
 *  Claude Code's Settings, so a section's pages are chosen here. A plugin's own
 *  sub-pages (Settings ▸ Plugins ▸ plugin) get a second row. */
export function SettingsSubpageHeader({ group, child }: { group: OverlayNavGroup; child?: OverlayNavLink }) {
  const children = group.children ?? []
  const grandchildren = child?.children ?? []

  return (
    <div className="mb-1 flex shrink-0 flex-col gap-2">
      <h2 className="shrink-0 px-2 text-[0.9375rem] font-semibold text-foreground">{group.label}</h2>
      {children.length > 0 && <SubpageTabs links={children} />}
      {grandchildren.length > 0 && <SubpageTabs links={grandchildren} />}
    </div>
  )
}
