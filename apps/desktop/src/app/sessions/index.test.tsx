import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $sessions } from '@/store/session'
import { $archivedSessions } from '@/store/sidebar-archive'
import type * as SidebarArchive from '@/store/sidebar-archive'
import type { SessionInfo } from '@/types/hermes'

import { SessionsView } from '.'

vi.mock('@/store/sidebar-archive', async importOriginal => ({
  ...(await importOriginal<typeof SidebarArchive>()),
  loadArchivedSessions: vi.fn(async () => undefined)
}))

const row = (id: string, title: string, extra: Partial<SessionInfo> = {}) =>
  ({ cwd: 'C:/work/app', id, last_active: 1_700_000_000, started_at: 1_700_000_000, title, ...extra }) as SessionInfo

const handlers = () => ({
  onArchiveSession: vi.fn(),
  onBranchSession: vi.fn(),
  onDeleteSession: vi.fn(),
  onNewSession: vi.fn(),
  onResumeSession: vi.fn()
})

describe('SessionsView', () => {
  afterEach(() => {
    cleanup()
    $sessions.set([])
    $archivedSessions.set([])
  })

  it('lists active sessions, filters by search, and opens one', () => {
    $sessions.set([row('a', 'Fix login bug'), row('b', 'Write release notes'), row('c', 'Old', { archived: true })])
    const on = handlers()

    render(<SessionsView {...on} />)

    expect(screen.getByText('Fix login bug')).toBeTruthy()
    expect(screen.queryByText('Old')).toBeNull()

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'release' } })
    expect(screen.queryByText('Fix login bug')).toBeNull()

    fireEvent.click(screen.getByText('Write release notes'))
    expect(on.onResumeSession).toHaveBeenCalledWith('b', expect.objectContaining({ id: 'b' }))
  })

  it('shows archived sessions on the Archived tab', () => {
    $sessions.set([row('a', 'Live one')])
    $archivedSessions.set([row('z', 'Shelved work', { archived: true })])

    render(<SessionsView {...handlers()} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Archived' }))

    expect(screen.getByText('Shelved work')).toBeTruthy()
    expect(screen.queryByText('Live one')).toBeNull()
  })

  it('starts a new session from the header button', () => {
    const on = handlers()

    render(<SessionsView {...on} />)
    fireEvent.click(screen.getByRole('button', { name: 'New session' }))

    expect(on.onNewSession).toHaveBeenCalledOnce()
  })
})
