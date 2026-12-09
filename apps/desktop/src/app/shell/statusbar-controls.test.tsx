import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from '@/components/ui/dropdown-menu'

import { StatusbarControls } from './statusbar-controls'

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.releasePointerCapture = vi.fn()
})

afterEach(cleanup)

// The approval menu's rows carry 1–3; the statusbar dropdown honours them, as Claude Code's mode menu does.
describe('statusbar menu shortcuts', () => {
  it('picks the row whose data-menu-shortcut matches the key', () => {
    const onValueChange = vi.fn()

    render(
      <MemoryRouter>
        <StatusbarControls
          items={[
            {
              id: 'mode',
              label: 'Mode',
              menuContent: (
                <DropdownMenuRadioGroup onValueChange={onValueChange} value="a">
                  {['a', 'b', 'c'].map((value, index) => (
                    <DropdownMenuRadioItem data-menu-shortcut={String(index + 1)} key={value} value={value}>
                      {value}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              ),
              variant: 'menu'
            }
          ]}
        />
      </MemoryRouter>
    )

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Mode' }), { button: 0, pointerType: 'mouse' })
    fireEvent.keyDown(screen.getByRole('menu'), { key: '2' })

    expect(onValueChange).toHaveBeenCalledWith('b')
  })
})
