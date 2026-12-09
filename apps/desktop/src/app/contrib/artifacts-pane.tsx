import { ArtifactsPanel } from '@/app/artifacts/artifacts-panel'
import { allPaneIds } from '@/components/pane-shell/tree/model'
import { bringPaneIntoGroup } from '@/components/pane-shell/tree/panel-add'
import { $layoutTree, registerPaneCloser, removeTreePane } from '@/components/pane-shell/tree/store'
import { registry } from '@/contrib/registry'
import { LocalizedTabTitle, translateNow } from '@/i18n'

export const ARTIFACTS_PANE_ID = 'artifacts'

let dispose: (() => void) | null = null

/**
 * The side panel's Artifacts tool is a pane only while it is open. A pane
 * registered for good would be adopted into every saved layout as a tab; this
 * one registers when the "+" menu (or a saved layout holding it) asks, and its
 * Close takes it out of the tree and the registry again.
 */
function ensureArtifactsPane(): void {
  if (dispose) {
    return
  }

  const unregister = registry.register({
    id: ARTIFACTS_PANE_ID,
    area: 'panes',
    title: translateNow('zones.panelArtifacts'),
    data: {
      placement: 'right',
      dock: { pane: 'files', pos: 'center' },
      tabTitle: () => <LocalizedTabTitle select={t => t.zones.panelArtifacts} />,
      tabTitleText: () => translateNow('zones.panelArtifacts')
    },
    render: () => <ArtifactsPanel />
  })

  registerPaneCloser(ARTIFACTS_PANE_ID, closeArtifactsPane)
  dispose = unregister
}

function closeArtifactsPane(): void {
  removeTreePane(ARTIFACTS_PANE_ID)
  registerPaneCloser(ARTIFACTS_PANE_ID)
  dispose?.()
  dispose = null
}

/** Open Artifacts as the front tab of the panel `groupId`. */
export function openArtifactsPane(groupId: string): void {
  ensureArtifactsPane()
  bringPaneIntoGroup(ARTIFACTS_PANE_ID, groupId)
}

/** A saved layout that still holds the tool brings it back after a relaunch. */
export function restoreArtifactsPane(): void {
  const check = () => {
    const tree = $layoutTree.get()

    if (!dispose && tree && allPaneIds(tree).includes(ARTIFACTS_PANE_ID)) {
      ensureArtifactsPane()
    }
  }

  check()
  $layoutTree.listen(check)
}
