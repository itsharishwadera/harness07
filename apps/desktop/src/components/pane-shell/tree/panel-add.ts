import { findGroupOfPane } from './model'
import { $layoutTree, activateTreePane, moveTreePane, openTreePane } from './store'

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
