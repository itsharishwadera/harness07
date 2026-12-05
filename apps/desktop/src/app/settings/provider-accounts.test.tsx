import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ConfirmHost } from '@/components/confirm-host'
import type { CredentialPoolEntry } from '@/hermes'
import { queryClient } from '@/lib/query-client'
import { $confirmRequest } from '@/store/confirm'
import type { OAuthProvider } from '@/types/hermes'

const listCredentialPool = vi.fn()
const removeCredentialPoolEntry = vi.fn()
const runInTerminal = vi.fn()

vi.mock('@/hermes', () => ({
  listCredentialPool: (...args: unknown[]) => listCredentialPool(...args),
  removeCredentialPoolEntry: (...args: unknown[]) => removeCredentialPoolEntry(...args)
}))

vi.mock('@/app/right-sidebar/store', () => ({
  runInTerminal: (command: string) => runInTerminal(command)
}))

vi.mock('@/store/notifications', () => ({ notify: vi.fn(), notifyError: vi.fn() }))

const { ProviderAccounts } = await import('./provider-accounts')

const ANTHROPIC: OAuthProvider = {
  cli_command: 'hermes auth add anthropic',
  disconnectable: false,
  docs_url: '',
  flow: 'external',
  id: 'anthropic',
  name: 'Anthropic Account',
  status: { logged_in: true }
}

function entry(index: number, patch: Partial<CredentialPoolEntry> = {}): CredentialPoolEntry {
  return {
    auth_type: 'oauth',
    has_refresh: true,
    id: `id${index}`,
    index,
    label: `account ${index}`,
    last_status: 'ok',
    priority: index - 1,
    request_count: 0,
    source: 'manual',
    token_preview: '…abcd',
    ...patch
  }
}

beforeEach(() => {
  queryClient.clear()
  removeCredentialPoolEntry.mockResolvedValue({ ok: true })
  Object.defineProperty(window, 'hermesDesktop', { configurable: true, value: { terminal: {} } })
})

afterEach(() => {
  cleanup()
  $confirmRequest.set(null)
  vi.clearAllMocks()
  Reflect.deleteProperty(window, 'hermesDesktop')
})

async function renderAccounts(onLeaveForTerminal = vi.fn()) {
  await act(async () => {
    render(
      <>
        <ProviderAccounts onLeaveForTerminal={onLeaveForTerminal} profile="work" provider={ANTHROPIC} />
        <ConfirmHost />
      </>
    )
  })
}

describe('connected provider accounts', () => {
  it("lists each saved account of this provider only, and says when one is resting or signed out", async () => {
    listCredentialPool.mockResolvedValue({
      providers: [
        {
          provider: 'anthropic',
          entries: [
            entry(1, { label: 'personal' }),
            entry(2, { label: 'work', last_status: 'exhausted' }),
            entry(3, { auth_type: 'api_key', label: 'team key', last_status: 'dead' })
          ]
        },
        { provider: 'openrouter', entries: [entry(1, { label: 'router key' })] }
      ]
    })

    await renderAccounts()

    expect(await screen.findByText('3 accounts')).toBeTruthy()
    expect(screen.getByText('personal')).toBeTruthy()
    expect(screen.getByText('work')).toBeTruthy()
    expect(screen.getByText('team key')).toBeTruthy()
    expect(screen.queryByText('router key')).toBeNull()
    expect(screen.getByText('Resting — hit its limit')).toBeTruthy()
    expect(screen.getByText('Sign in again')).toBeTruthy()
    expect(listCredentialPool).toHaveBeenCalledWith('work')
  })

  it('removes the chosen account by its position, only after confirming', async () => {
    listCredentialPool.mockResolvedValue({
      providers: [{ provider: 'anthropic', entries: [entry(1, { label: 'personal' }), entry(2, { label: 'work' })] }]
    })

    await renderAccounts()
    fireEvent.click(await screen.findByRole('button', { name: 'Remove work' }))
    expect(removeCredentialPoolEntry).not.toHaveBeenCalled()

    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    })

    await waitFor(() => expect(removeCredentialPoolEntry).toHaveBeenCalledWith('anthropic', 2, 'work'))
  })

  it("adds another account by running the provider's sign-in, under the harness07 command, in the terminal", async () => {
    listCredentialPool.mockResolvedValue({ providers: [] })
    const leave = vi.fn()

    await renderAccounts(leave)
    fireEvent.click(await screen.findByRole('button', { name: 'Add another account' }))

    expect(leave).toHaveBeenCalled()
    expect(runInTerminal).toHaveBeenCalledWith('harness07 auth add anthropic')
  })
})
