import type { OverlayNavGroup, OverlayNavLink } from '../overlays/overlay-split-layout'

/** The open page's name as the window's section title ("Main model", "Appearance"). */
export function SettingsSubpageHeader({ group, child }: { group: OverlayNavGroup; child?: OverlayNavLink }) {
  // A third rail level (a plugin's sub-page under Settings ▸ Plugins).
  const grandchild = child?.children?.find(link => link.active)
  const title = (grandchild ?? child ?? group).label

  return <h2 className="mb-1 shrink-0 px-2 text-[0.9375rem] font-semibold text-foreground">{title}</h2>
}
