// The one floating-list look. DropdownMenu, Select, and every Popover + cmdk
// picker (`<PopoverContent variant="menu">` + `<Command variant="menu">`) paint
// through these, so a list reads the same wherever it opens. Change the menu
// here, never per call site.

// `dt-portal-scrollbar` reproduces the thin themed scrollbar from
// `.scrollbar-dt` for portaled overlays (Radix renders under document.body,
// outside #root's scope). See styles.css.
//
// Claude Code's menu: an opaque sheet with 14px corners, a soft two-layer drop shadow and no
// outline in light themes (dark themes keep a hairline, where a shadow alone is lost).
// Radii are fixed rems: themes shrink `rounded-xl` toward square.
export const menuSurfaceClass =
  'dt-portal-scrollbar rounded-[0.875rem] border border-transparent bg-(--ui-bg-elevated) p-1.5 text-[0.875rem] text-popover-foreground shadow-[0_8px_24px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.08)] dark:border-(--ui-stroke-secondary) dark:shadow-[0_8px_24px_rgba(0,0,0,0.4),0_2px_6px_rgba(0,0,0,0.3)]'

export const menuMotionClass =
  'data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95'

// Row shape only. Each primitive adds its own highlight/disabled selectors:
// Radix rows take real focus (`focus:`), cmdk rows stay behind the input and
// mark `data-selected="true"`.
// 28px rows with 8px corners at 14px, as Claude Code's; two-line rows grow.
export const menuItemClass =
  "relative flex min-h-7 items-center gap-2.5 rounded-[0.5rem] px-2 py-1 text-[0.875rem] leading-5 focus-visible:outline-hidden select-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

export const menuItemFocusClass = 'focus:bg-(--ui-control-active-background) focus:text-foreground'

// A group's name over its rows: sentence case, 13px medium, muted (Claude Code's "Model",
// "Fast mode"), not the uppercase card header.
export const menuLabelClass = 'px-2 pt-1.5 pb-1 text-[0.8125rem] leading-4 font-medium text-(--ui-text-tertiary)'

// A filter field at the top of a menu, above a divider.
export const menuSearchInputClass =
  'mb-1 h-9 w-full rounded-[0.5rem] bg-transparent px-2 text-[0.875rem] text-foreground outline-none placeholder:text-muted-foreground'

// A muted line under the rows: a tip, an empty state, a footnote.
export const menuHintClass = 'px-2 py-1.5 text-xs text-muted-foreground'

// A divider between sections, inset 10px from the menu's edge (the surface's 6px + 4px).
export const menuSeparatorClass = 'mx-1 my-1.5 h-px bg-[color-mix(in_srgb,var(--dt-foreground)_10%,transparent)]'
