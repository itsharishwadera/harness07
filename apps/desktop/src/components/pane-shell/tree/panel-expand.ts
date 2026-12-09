import { atom } from 'nanostores'

/**
 * The tool panel spread over the chat (Claude Code's side panel "Expand"). Only the
 * zone id: the chat's column folds to zero width in CSS (styles.css,
 * `[data-panel-expanded]`) and stays mounted, so its scroll and draft survive.
 */
export const $expandedPanelGroup = atom<null | string>(null)

export function togglePanelExpanded(groupId: string): void {
  $expandedPanelGroup.set($expandedPanelGroup.get() === groupId ? null : groupId)
}

/** Drop the expansion when its zone stops being an open tool panel. */
export function clearPanelExpanded(groupId: string): void {
  if ($expandedPanelGroup.get() === groupId) {
    $expandedPanelGroup.set(null)
  }
}
