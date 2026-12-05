import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { setTerminalTakeover } from '@/app/right-sidebar/store'
import { $terminals, closeAllTerminals, createTerminal } from '@/app/right-sidebar/terminal/terminals'
import { group, split } from '@/components/pane-shell/tree/model'
import { $panelAdd } from '@/components/pane-shell/tree/panel-menu'
import { $dismissedPanes, $hiddenTreePanes, $layoutTree } from '@/components/pane-shell/tree/store'
import { registry } from '@/contrib/registry'

import { registerSidePanelMenu } from './layout-presets'

// The Side panel's "+" → Terminal: the first pick shows the terminal; every pick after that,
// while it is showing in that panel, opens one more shell (Claude Code's multi-terminal panel).

const disposers: (() => void)[] = []

const runTerminalItem = () =>
  $panelAdd
    .get()!
    .items()
    .find(item => item.id === 'terminal')!
    .run('panel')

beforeEach(() => {
  window.localStorage.clear()
  $dismissedPanes.set(new Set())
  $hiddenTreePanes.set(new Set())
  closeAllTerminals()

  for (const [id, data] of [
    ['workspace', { placement: 'main', uncloseable: true }],
    ['files', { placement: 'right' }],
    ['terminal', { placement: 'bottom' }]
  ] as const) {
    disposers.push(registry.register({ area: 'panes', data, id, render: () => null, title: id }))
  }

  disposers.push(registerSidePanelMenu())
  $layoutTree.set(split('row', [group(['workspace'], { id: 'main' }), group(['files', 'terminal'], { id: 'panel' })]))
})

afterEach(() => {
  disposers.splice(0).forEach(dispose => dispose())
  closeAllTerminals()
  setTerminalTakeover(false)
  $layoutTree.set(null)
})

describe('Side panel + → Terminal', () => {
  it('adds another terminal when one is already showing in the panel', () => {
    setTerminalTakeover(true)
    createTerminal('')

    runTerminalItem()
    runTerminalItem()

    expect($terminals.get()).toHaveLength(3)
  })

  it('only shows the terminal when it was not open yet', () => {
    setTerminalTakeover(false)

    runTerminalItem()

    expect($terminals.get()).toHaveLength(0)
  })
})
