import { atom } from 'nanostores'

/**
 * A zone's "+" menu (harness07 Side panel, the Claude Code shape): the app registers what can be
 * brought into a tool panel — a new Browser, the terminal, the file tree, the changes view — and
 * which zones carry the menu. The layout stays generic: it only draws the menu and hands the
 * chosen item the zone it was opened from.
 */
export interface PanelAddItem {
  /** Codicon name. */
  icon: string
  id: string
  label: string
  run: (groupId: string) => void
  shortcut?: string
  /** Items sharing a section sit together; a rule separates sections. */
  section?: number
}

export interface PanelAddConfig {
  /** Whether a zone holding these panes is a tool panel that gets the menu. */
  appliesTo: (paneIds: readonly string[]) => boolean
  items: () => readonly PanelAddItem[]
  /** The panel's resting width across a row, in place of its tenants' own sidebar widths
   *  (Claude Code opens its side panel at half the window). A sash drag still resizes it. */
  width?: string
}

export const $panelAdd = atom<null | PanelAddConfig>(null)

/** The width a zone holding `paneIds` takes as a tool panel, or null when it is not one
 *  (a zone with the chat in it is never a panel). */
export function panelZoneWidth(paneIds: readonly string[]): null | string {
  const config = $panelAdd.get()

  if (!config?.width || paneIds.includes('workspace') || !config.appliesTo(paneIds)) {
    return null
  }

  return config.width
}

export function registerPanelAdd(config: PanelAddConfig): () => void {
  $panelAdd.set(config)

  return () => {
    if ($panelAdd.get() === config) {
      $panelAdd.set(null)
    }
  }
}
