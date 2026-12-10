// @vitest-environment jsdom
// A key pasted with something after it (a provider's key list shows the creation time beside each
// key) is caught in the box: a warning, and no Save until it is fixed. Passwords may hold spaces.
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { I18nProvider } from '@/i18n'
import type { EnvVarInfo } from '@/types/hermes'

import { KeyField } from './credential-key-ui'

afterEach(cleanup)

const info = (isPassword = true): EnvVarInfo =>
  ({ advanced: false, category: 'provider', description: '', is_password: isPassword, is_set: false }) as EnvVarInfo

function Harness({ varKey, onSave }: { varKey: string; onSave: (key: string) => void }) {
  const [edits, setEdits] = useState<Record<string, string>>({})

  return (
    <I18nProvider configClient={null} initialLocale="en">
      <KeyField
        info={info()}
        rowProps={{ edits, onClear: vi.fn(), onReveal: vi.fn(), onSave, revealed: {}, saving: null, setEdits }}
        varKey={varKey}
      />
    </I18nProvider>
  )
}

function typeInto(container: HTMLElement, value: string) {
  const input = container.querySelector('input')!

  act(() => {
    fireEvent.focus(input)
  })
  act(() => {
    fireEvent.change(container.querySelector('input')!, { target: { value } })
  })

  return container.querySelector('input')!
}

describe('API key space check', () => {
  it('warns about a key with text after it and will not save it', () => {
    const onSave = vi.fn()
    const { container } = render(<Harness onSave={onSave} varKey="NVIDIA_API_KEY" />)
    const input = typeInto(container, 'nvapi-abc12310:49 AM')

    expect(container.querySelector('[data-slot="key-space-warning"]')?.textContent).toContain('has no spaces')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(container.querySelector('button')?.textContent ?? '').not.toContain('Save')

    act(() => {
      fireEvent.keyDown(input, { key: 'Enter' })
    })
    expect(onSave).not.toHaveBeenCalled()
  })

  it('saves a clean key, spaces around it included', () => {
    const onSave = vi.fn()
    const { container } = render(<Harness onSave={onSave} varKey="NVIDIA_API_KEY" />)
    const input = typeInto(container, '  nvapi-abc123  ')

    expect(container.querySelector('[data-slot="key-space-warning"]')).toBeNull()
    act(() => {
      fireEvent.keyDown(input, { key: 'Enter' })
    })
    expect(onSave).toHaveBeenCalledWith('NVIDIA_API_KEY', 'NVIDIA_API_KEY')
  })

  it('leaves passwords with spaces alone', () => {
    const { container } = render(<Harness onSave={vi.fn()} varKey="SUDO_PASSWORD" />)

    typeInto(container, 'correct horse battery')

    expect(container.querySelector('[data-slot="key-space-warning"]')).toBeNull()
  })
})
