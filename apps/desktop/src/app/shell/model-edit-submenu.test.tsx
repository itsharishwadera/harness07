import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSub,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'

import {
  type DaybreakControl,
  type FastControl,
  ModelEditSubmenu,
  type ModelOptionsPart,
  ModelOptionsPartContext
} from './model-edit-submenu'

// Radix calls these on open; jsdom doesn't implement them.
beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.releasePointerCapture = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

// Render the submenu inside an open menu/sub so its content (switches) mounts.
function renderSubmenu(opts: {
  daybreak?: DaybreakControl
  defaultEffort?: string
  effort?: string
  fastControl: FastControl
  isActive?: boolean
  onSelectModel?: (model: string) => void
  onSetOptions: (patch: { effort?: string; fast?: boolean }) => void
  reasoning: boolean
  serviceTier?: string
  ultrafastSupported?: boolean
}) {
  return render(
    <DropdownMenu open>
      <DropdownMenuContent>
        <DropdownMenuSub open>
          <DropdownMenuSubTrigger>edit</DropdownMenuSubTrigger>
          <ModelEditSubmenu
            daybreak={opts.daybreak}
            defaultEffort={opts.defaultEffort ?? 'medium'}
            effort={opts.effort ?? 'medium'}
            fastControl={opts.fastControl}
            isActive={opts.isActive ?? true}
            model="m1"
            onSelectModel={opts.onSelectModel ?? vi.fn()}
            onSetOptions={opts.onSetOptions}
            provider="p1"
            reasoning={opts.reasoning}
            serviceTier={opts.serviceTier}
            ultrafastSupported={opts.ultrafastSupported}
          />
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// The submenu is PURE: it reports edits and never writes to a session, a
// preset store, or the gateway. That's the invariant that lets the same
// component drive a live chat session AND a detached per-task override — if it
// ever writes directly again, picking an effort for a kanban card would reach
// over and change the user's live chat.
describe('ModelEditSubmenu reports edits without performing them', () => {
  it('param fast: reports the toggle', () => {
    const onSetOptions = vi.fn()
    renderSubmenu({ fastControl: { kind: 'param', on: true }, onSetOptions, reasoning: false })

    fireEvent.click(screen.getByRole('switch'))

    expect(onSetOptions).toHaveBeenCalledWith({ fast: false })
  })

  it('thinking: toggling off reports the none level', () => {
    const onSetOptions = vi.fn()
    renderSubmenu({ fastControl: { kind: 'none' }, onSetOptions, reasoning: true })

    // Thinking starts on (medium); toggling it off reports 'none'.
    fireEvent.click(screen.getByRole('switch'))

    expect(onSetOptions).toHaveBeenCalledWith({ effort: 'none' })
  })

  it('thinking: toggling back on restores the row level, not the hardcoded default', () => {
    const onSetOptions = vi.fn()
    renderSubmenu({
      defaultEffort: 'high',
      effort: 'none',
      fastControl: { kind: 'none' },
      onSetOptions,
      reasoning: true
    })

    fireEvent.click(screen.getByRole('switch'))

    expect(onSetOptions).toHaveBeenCalledWith({ effort: 'high' })
  })

  it('variant fast: swaps the model only when the row is active', () => {
    const onSelectModel = vi.fn()
    const onSetOptions = vi.fn()

    renderSubmenu({
      fastControl: { baseId: 'm1', fastId: 'm1-fast', kind: 'variant', on: false },
      isActive: false,
      onSelectModel,
      onSetOptions,
      reasoning: false
    })

    fireEvent.click(screen.getByRole('switch'))

    // Inactive rows stay preference-only — no model switch.
    expect(onSetOptions).toHaveBeenCalledWith({ fast: true })
    expect(onSelectModel).not.toHaveBeenCalled()
  })

  it('variant fast: active row swaps to the -fast sibling', () => {
    const onSelectModel = vi.fn()
    const onSetOptions = vi.fn()

    renderSubmenu({
      fastControl: { baseId: 'm1', fastId: 'm1-fast', kind: 'variant', on: false },
      onSelectModel,
      onSetOptions,
      reasoning: false
    })

    fireEvent.click(screen.getByRole('switch'))

    expect(onSelectModel).toHaveBeenCalledWith('m1-fast')
  })
})

describe('the Daybreak switch', () => {
  it('appears only when the row is offered it, and reports the flip to its owner', () => {
    const set = vi.fn()
    renderSubmenu({
      daybreak: { on: true, set },
      fastControl: { kind: 'none' },
      onSetOptions: vi.fn(),
      reasoning: false
    })

    fireEvent.click(screen.getByRole('switch', { name: 'Daybreak' }))

    expect(set).toHaveBeenCalledWith(false)
  })

  it('is absent without an offer', () => {
    renderSubmenu({ fastControl: { kind: 'param', on: false }, onSetOptions: vi.fn(), reasoning: false })

    expect(screen.queryByRole('switch', { name: 'Daybreak' })).toBeNull()
  })
})

describe('inherited ultrafast tier on models without ultrafast support', () => {
  it('keeps the Fast switch checked on an active -fast variant model', () => {
    renderSubmenu({
      fastControl: { baseId: 'm1', fastId: 'm1-fast', kind: 'variant', on: true },
      onSetOptions: vi.fn(),
      reasoning: false,
      serviceTier: 'ultrafast',
      ultrafastSupported: false
    })

    expect(screen.getByRole('switch', { name: 'Fast' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByRole('switch', { name: 'Ultrafast' })).toBeNull()
  })

  it('keeps the Fast switch off on a param fast-only model when serviceTier is ultrafast', () => {
    renderSubmenu({
      fastControl: { kind: 'param', on: true },
      onSetOptions: vi.fn(),
      reasoning: false,
      serviceTier: 'ultrafast',
      ultrafastSupported: false
    })

    expect(screen.getByRole('switch', { name: 'Fast' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByRole('switch', { name: 'Ultrafast' })).toBeNull()
  })
})

// The composer model menu mounts the options twice, as Claude Code's menu has
// them: levels in the Effort submenu, the speed switches in a "Fast mode"
// section of their own that vanishes when the model has no speed control.
describe('split into Effort and Fast mode parts', () => {
  const renderPart = (part: ModelOptionsPart, fastControl: FastControl, onSetOptions = vi.fn()) =>
    render(
      <ModelOptionsPartContext.Provider value={part}>
        <DropdownMenu open>
          <DropdownMenuContent>
            <DropdownMenuSub open>
              <DropdownMenuSubTrigger>edit</DropdownMenuSubTrigger>
              <ModelEditSubmenu
                defaultEffort="high"
                effort="medium"
                fastControl={fastControl}
                isActive
                model="m1"
                onSelectModel={vi.fn()}
                onSetOptions={onSetOptions}
                provider="p1"
                reasoning
              />
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
      </ModelOptionsPartContext.Provider>
    )

  it('effort part keeps the levels and Thinking but drops the Fast switch', () => {
    renderPart('effort', { kind: 'param', on: false })

    expect(screen.getByRole('menuitemradio', { name: /^Medium/ })).toBeTruthy()
    expect(screen.getByText('Thinking')).toBeTruthy()
    // Thinking's is the one switch left: Fast moved to its own section.
    expect(screen.getAllByRole('switch')).toHaveLength(1)
  })

  it('tags the profile default level, not the selected one', () => {
    renderPart('effort', { kind: 'none' })

    expect(screen.getByRole('menuitemradio', { name: /^High/ }).textContent).toContain('Default')
    expect(screen.getByRole('menuitemradio', { name: /^Medium/ }).textContent).not.toContain('Default')
  })

  it('speed part shows only the Enable fast mode switch and reports the flip', () => {
    const onSetOptions = vi.fn()
    renderPart('speed', { kind: 'param', on: false }, onSetOptions)

    expect(screen.queryByRole('menuitemradio')).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: 'Enable fast mode' }))
    expect(onSetOptions).toHaveBeenCalledWith({ fast: true })
  })

  it('speed part renders nothing when the model has no speed control', () => {
    renderPart('speed', { kind: 'none' })

    expect(screen.queryByText('Fast mode')).toBeNull()
    expect(screen.queryByText('No options for this model')).toBeNull()
    expect(screen.queryByRole('switch')).toBeNull()
  })
})
