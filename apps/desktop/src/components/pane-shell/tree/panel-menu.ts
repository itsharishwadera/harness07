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
}

export interface PanelAddConfig {
  /** Whether a zone holding these panes is a tool panel that gets the menu. */
  appliesTo: (paneIds: readonly string[]) => boolean
  items: () => readonly PanelAddItem[]
}

export const $panelAdd = atom<null | PanelAddConfig>(null)

export function registerPanelAdd(config: PanelAddConfig): () => void {
  $panelAdd.set(config)

  return () => {
    if ($panelAdd.get() === config) {
      $panelAdd.set(null)
    }
  }
}
