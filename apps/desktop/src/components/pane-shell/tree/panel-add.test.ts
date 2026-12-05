import { atom } from 'nanostores'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { registry } from '@/contrib/registry'

import { findGroupOfPane, group, split } from './model'
import { bringPaneIntoGroup } from './panel-add'
import { $dismissedPanes, $hiddenTreePanes, $layoutTree, bindToolPaneCollapse } from './store'

// The Side panel's "+": choosing Terminal (or Files, Changes) shows that pane as the front tab of
// the panel the menu was opened from — wherever it lived before, and open even if it was closed.

const disposers: (() => void)[] = []

beforeEach(() => {
  window.localStorage.clear()
  $dismissedPanes.set(new Set())
  $hiddenTreePanes.set(new Set())

  for (const [id, data] of [
    ['workspace', { placement: 'main', uncloseable: true }],
    ['files', { placement: 'right' }],
    ['review', { placement: 'right' }],
    ['terminal', { placement: 'bottom' }]
  ] as const) {
    disposers.push(registry.register({ area: 'panes', data, id, render: () => null, title: id }))
  }
})

afterEach(() => {
  disposers.splice(0).forEach(dispose => dispose())
  $layoutTree.set(null)
})

describe('bringing a pane into a tool panel', () => {
  it('moves the terminal from its own zone into the panel and fronts it', () => {
    $layoutTree.set(
      split('row', [
        group(['workspace'], { id: 'main' }),
        split('column', [group(['files', 'review'], { id: 'panel' }), group(['terminal'], { id: 'bottom' })])
      ])
    )

    bringPaneIntoGroup('terminal', 'panel')

    const panel = findGroupOfPane($layoutTree.get()!, 'terminal')

    expect(panel?.id).toBe('panel')
    expect(panel?.active).toBe('terminal')
  })

  it('opens a closed terminal through its own toggle, so the toggle stays truthful', () => {
    const $open = atom(false)

    bindToolPaneCollapse(
      'terminal',
      $open,
      () => $open.set(false),
      () => $open.set(true)
    )
    $layoutTree.set(split('row', [group(['workspace'], { id: 'main' }), group(['files', 'terminal'], { id: 'panel' })]))

    bringPaneIntoGroup('terminal', 'panel')

    expect($open.get()).toBe(true)
    expect(findGroupOfPane($layoutTree.get()!, 'terminal')?.active).toBe('terminal')
  })
})
