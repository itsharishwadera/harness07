import { afterEach, describe, expect, it } from 'vitest'

import type { Contribution } from '@/contrib/types'

import { group } from '../model'
import { registerPanelAdd } from '../panel-menu'

import { fixedTrackSize, type TrackContext } from './track-model'

const PANES: Record<string, Contribution> = {
  files: { area: 'panes', data: { placement: 'right', width: '237px', maxWidth: '20rem' }, id: 'files', render: () => null },
  terminal: { area: 'panes', data: { placement: 'bottom', height: '20vh' }, id: 'terminal', render: () => null }
}

const ctx = (overrides: TrackContext['overrides'] = {}): TrackContext => ({
  overrides,
  paneFor: id => PANES[id],
  paneGone: () => false
})

let dispose: (() => void) | undefined

afterEach(() => dispose?.())

describe('the Side panel width', () => {
  it('opens at the panel width rather than its sidebar tenant’s, and a sash drag still sizes it', () => {
    dispose = registerPanelAdd({ appliesTo: ids => ids.includes('files'), items: () => [], width: '50vw' })
    const panel = group(['files', 'terminal'])

    expect(fixedTrackSize(panel, 'row', ctx())).toBe('50vw')
    expect(fixedTrackSize(panel, 'row', ctx({ files: { widthOverride: 480 } }))).toBe('480px')
  })

  it('leaves a plain files rail at its own width', () => {
    dispose = registerPanelAdd({ appliesTo: () => false, items: () => [], width: '50vw' })

    expect(fixedTrackSize(group(['files']), 'row', ctx())).toBe('237px')
  })
})
