import { ARTIFACTS_PANE_ID, openArtifactsPane, restoreArtifactsPane } from '@/app/contrib/artifacts-pane'
import { $terminalTakeover } from '@/app/right-sidebar/store'
import { $terminals, createTerminal } from '@/app/right-sidebar/terminal/terminals'
import { findGroupOfPane, group, mirrorTreeHorizontal, split } from '@/components/pane-shell/tree/model'
import { bringPaneIntoGroup } from '@/components/pane-shell/tree/panel-add'
import { registerPanelAdd } from '@/components/pane-shell/tree/panel-menu'
import { registerBundledPresets } from '@/components/pane-shell/tree/presets'
import { $layoutTree, applyTree, noteActiveTreeGroup, setTreeSideCollapsed } from '@/components/pane-shell/tree/store'
import { translateNow } from '@/i18n'
import { formatCombo } from '@/lib/keybinds/combo'
import { readKey, writeKey } from '@/lib/storage'
import { bindingsFor } from '@/store/keybinds'
import { newBrowserTab } from '@/store/preview'
import { PREVIEW_TILE_PREFIX } from '@/store/preview-explicit'

// ---------------------------------------------------------------------------
// Layout presets — CHAT (main) always dominates.
// ---------------------------------------------------------------------------

// The REAL default: sessions left, chat main, and the right sidebars in column
// order main | … | review | file-browser (files outermost). Each is its OWN
// zone. Review collapses to nothing while its pane is hidden (⌘G off).
//
// Preview tiles are DYNAMIC panes (like session tiles), so no preset names one:
// they're registered by watchPreviewTiles as tabs open, and dockPaneBeside lands
// each one directly beside the file tree wherever that currently lives — so a
// file double-click still slides a preview open as its own pane next to the
// tree, never as a tab stacked into the files sidebar.
export const DEFAULT_TREE = split(
  'row',
  [
    group(['sessions'], { id: 'grp-sessions' }),
    group(['workspace'], { id: 'grp-main' }),
    split(
      'column',
      [
        split(
          'row',
          [group(['review'], { id: 'grp-review' }), group(['files'], { id: 'grp-files' })],
          [1, 1.2],
          'spl-rail'
        ),
        group(['terminal'], { id: 'grp-terminal' })
      ],
      [1.6, 1],
      'spl-right'
    )
  ],
  [1, 3.4, 1.25],
  'spl-root'
)

// harness07's Side panel (the Claude Code shape): sessions, the chat, and ONE right panel whose
// tabs are the tooling — Files, Terminal, Changes — with Browser tabs stacking into the same
// panel (preview-tile.tsx anchors them to the files pane when it shares a zone with the other
// tools) and the panel's "+" bringing any of them back. One place for everything beside the chat.
export const SIDE_PANEL_GROUP_ID = 'grp-panel'

export const SIDE_PANEL_TREE = split(
  'row',
  [
    group(['sessions'], { id: 'grp-sessions' }),
    group(['workspace'], { id: 'grp-main' }),
    group(['files', 'terminal', 'review'], { id: SIDE_PANEL_GROUP_ID })
  ],
  [1, 3.2, 1.7],
  'spl-root'
)

// Installs from before the Side panel keep their saved layout; move them onto it once, the way
// a fresh install starts. Picking any other layout afterwards sticks.
const SIDE_PANEL_ADOPTED_KEY = 'harness07.layout.sidePanelAdopted.v1'

export function adoptSidePanelOnce() {
  if (readKey(SIDE_PANEL_ADOPTED_KEY)) {
    return
  }

  writeKey(SIDE_PANEL_ADOPTED_KEY, '1')
  applyTree(SIDE_PANEL_TREE, 'side-panel')
  // Show it, even where the right side had been folded away under the old layout.
  setTreeSideCollapsed('right', false)
}

const PANEL_TOOL_PANES = new Set(['files', 'terminal', 'review', ARTIFACTS_PANE_ID])

const isPanelTenant = (paneId: string) =>
  PANEL_TOOL_PANES.has(paneId) || paneId.startsWith(`${PREVIEW_TILE_PREFIX}:`)

/** The Side panel's "+" menu: any zone holding the tooling (or a Browser) can open the rest of it
 *  as tabs. A Browser is always a new one; the tools are one of a kind, so they move here. */
/** The action's first bound key, as the menu shows it beside the item. */
function shortcutFor(actionId: string): string | undefined {
  const combo = bindingsFor(actionId)[0]

  return combo ? formatCombo(combo) : undefined
}

export function registerSidePanelMenu() {
  restoreArtifactsPane()

  return registerPanelAdd({
    appliesTo: paneIds => paneIds.some(isPanelTenant),
    // Claude Code opens its side panel at half the window.
    width: '50vw',
    // Claude Code's order: Changes and Files, then the rest beside them.
    items: () => [
      {
        section: 0,
        id: 'review',
        icon: 'git-compare',
        label: translateNow('zones.panelChanges'),
        shortcut: shortcutFor('view.toggleReview'),
        run: groupId => bringPaneIntoGroup('review', groupId)
      },
      {
        section: 0,
        id: 'files',
        icon: 'files',
        label: translateNow('zones.panelFiles'),
        shortcut: shortcutFor('view.showFiles'),
        run: groupId => bringPaneIntoGroup('files', groupId)
      },
      {
        section: 1,
        id: 'browser',
        icon: 'globe',
        label: translateNow('zones.panelBrowser'),
        shortcut: shortcutFor('view.showBrowser'),
        run: groupId => {
          noteActiveTreeGroup(groupId)
          newBrowserTab()
        }
      },
      {
        section: 1,
        id: 'terminal',
        icon: 'terminal',
        label: translateNow('zones.panelTerminal'),
        shortcut: shortcutFor('view.showTerminal'),
        run: groupId => {
          // Already open in this panel: the menu adds ANOTHER shell, as Claude Code's does.
          const tree = $layoutTree.get()

          const showing =
            $terminalTakeover.get() &&
            $terminals.get().length > 0 &&
            tree !== null &&
            findGroupOfPane(tree, 'terminal')?.id === groupId

          bringPaneIntoGroup('terminal', groupId)

          if (showing) {
            createTerminal()
          }
        }
      },
      {
        section: 1,
        id: 'artifacts',
        icon: 'sparkle',
        label: translateNow('zones.panelArtifacts'),
        run: openArtifactsPane
      }
    ]
  })
}

// Focus is one column of attention: files and review are tabs BEHIND the chat,
// the terminal a collapsed rail under it — opening the terminal must never
// cover the conversation, which a terminal tab did.
const FOCUS_TREE = split(
  'row',
  [group(['sessions']), split('column', [group(['workspace', 'files', 'review']), group(['terminal'])], [3, 1])],
  [1, 4.6]
)

// Basic is sessions and chat with the tooling RESTING in its own slots: the
// terminal a collapsed rail under the chat (its column carries the chat, so
// ⌘J folding the right side can never take the rail with it), review and
// files a right column that ⌘J / ⌘G open. A tree that simply omitted them was
// a lie — applying it adopts every missing pane back in as workspace tabs,
// which is Focus.
export const BASIC_TREE = split(
  'row',
  [
    group(['sessions']),
    split('column', [group(['workspace']), group(['terminal'])], [3, 1]),
    split('row', [group(['review']), group(['files'])], [1, 1.2])
  ],
  [1, 3.4, 1.25]
)

const BASIC_RESTING = ['terminal', 'files', 'review'] as const

const TERMINAL_TREE = split(
  'column',
  [
    split('row', [group(['sessions']), group(['workspace']), group(['files', 'review'])], [1, 3.2, 1.2]),
    group(['terminal'])
  ],
  [3, 1]
)

// Terminal deck places the tooling without opening it: the terminal rests as
// its bottom rail and files/review as a closed right column, so ⌃` and ⌘J open
// each one in its deck slot. Review rests with files: closing the file tree
// collapses their shared column, and an open review there would leave ⌘G
// reading open while nothing shows.
const TERMINAL_RESTING = ['terminal', 'files', 'review'] as const

// The first-run intro's borrowed layout: the chat alone, no tab strip. Unlisted,
// and applied while layout persistence is held (onboarding/first-run/assembly.ts).
export const DEMO_LAYOUT_ID = 'demo'

export const DEMO_TREE = group(['workspace'], { tabStrip: 'never' })

const QUAD_TREE = split(
  'column',
  [
    split('row', [group(['sessions', 'files']), group(['workspace'])], [1, 3]),
    split('row', [group(['terminal']), group(['review'])], [1.4, 1])
  ],
  [3, 1]
)

export function registerLayoutPresets() {
  // Simple is always the Basic arrangement; its one choice is which side the
  // sidebar sits. The decks are Advanced — arranging tooling is the point.
  return registerBundledPresets([
    { id: 'side-panel', title: 'Side panel', order: -1, tree: SIDE_PANEL_TREE, tier: 'simple' },
    { id: 'side-panel-advanced', title: 'Side panel', order: -1, tree: SIDE_PANEL_TREE, tier: 'advanced' },
    { id: 'sidebar-left', title: 'Sidebar left', order: 0, tree: BASIC_TREE, resting: BASIC_RESTING, tier: 'simple' },
    {
      id: 'sidebar-right',
      title: 'Sidebar right',
      order: 1,
      tree: mirrorTreeHorizontal(BASIC_TREE),
      resting: BASIC_RESTING,
      tier: 'simple'
    },
    { id: 'default', title: 'Default', order: 0, tree: DEFAULT_TREE, tier: 'advanced' },
    { id: 'basic', title: 'Basic', order: 5, tree: BASIC_TREE, resting: BASIC_RESTING, tier: 'advanced' },
    { id: 'focus', title: 'Focus', order: 10, tree: FOCUS_TREE, resting: ['terminal'], tier: 'advanced' },
    {
      id: 'terminal-deck',
      title: 'Terminal deck',
      order: 20,
      tree: TERMINAL_TREE,
      resting: TERMINAL_RESTING,
      tier: 'advanced'
    },
    { id: 'quad', title: 'Quad', order: 30, tree: QUAD_TREE, tier: 'advanced' },
    { id: DEMO_LAYOUT_ID, listed: false, title: 'Demo', order: 40, tree: DEMO_TREE }
  ])
}
