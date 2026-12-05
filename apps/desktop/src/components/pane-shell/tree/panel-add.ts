import { atom } from 'nanostores'

import { findGroupOfPane } from './model'
import { $layoutTree, activateTreePane, moveTreePane, openTreePane } from './store'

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

/** Show a pane as the front tab of `groupId`: open it through its owning store, bring it into
 *  the zone when it lives elsewhere (or was closed), and activate it there. */
export function bringPaneIntoGroup(paneId: string, groupId: string) {
  openTreePane(paneId)

  const tree = $layoutTree.get()
  const current = tree ? findGroupOfPane(tree, paneId) : null

  if (current && current.id !== groupId) {
    moveTreePane(paneId, { groupId, pos: 'center' })
  }

  activateTreePane(groupId, paneId)
}
