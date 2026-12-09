import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import { $backgroundStatusBySession } from '@/store/composer-status'
import { $previewStatusBySession } from '@/store/preview-status'

import { QueuePanel } from '../queue-panel'

import { ComposerStatusStack } from './index'

const noop = () => {}

const queue = (
  <QueuePanel
    busy
    editingId={null}
    entries={[{ attachments: [], id: 'queued', queuedAt: 1, text: 'Queued request' }]}
    onDelete={noop}
    onEdit={noop}
    onResume={noop}
    onSendNow={noop}
    parked={false}
  />
)

const stack = (queued: boolean) => (
  <MemoryRouter>
    <ComposerStatusStack queue={queued ? queue : null} sessionId="owner" />
  </MemoryRouter>
)

function expectBefore(before: HTMLElement, after: HTMLElement) {
  expect(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
}

afterEach(() => {
  cleanup()
  $backgroundStatusBySession.set({})
  $previewStatusBySession.set({})
})

const server = () =>
  $backgroundStatusBySession.set({
    owner: [{ id: 'process', type: 'background', state: 'running', title: 'Preview server' }]
  })

it('keeps a dev-server link below the queue, and only while the server runs', () => {
  $previewStatusBySession.set({ owner: [{ cwd: '/tmp', id: 'url', label: 'Live preview', target: 'http://localhost:5174' }] })
  server()

  const view = render(stack(true))
  const link = screen.getByText('Live preview')
  expectBefore(screen.getByRole('button', { name: /1 Queued/ }), link)
  expectBefore(screen.getByText('Queued request'), link)

  view.rerender(stack(false))
  view.rerender(stack(true))
  expectBefore(screen.getByRole('button', { name: /1 Queued/ }), screen.getByText('Live preview'))

  act(() => $backgroundStatusBySession.set({}))
  expect(screen.queryByText('Live preview')).toBeNull()
})

it('folds several previews into one closed line and keeps a single one open', () => {
  const a = { cwd: '/tmp', id: 'a', label: 'localhost:5173', target: 'http://localhost:5173' }
  const b = { cwd: '/tmp', id: 'b', label: 'localhost:8000', target: 'http://localhost:8000' }
  $previewStatusBySession.set({ owner: [a, b] })
  server()

  render(stack(false))
  expect(screen.queryByText('localhost:5173')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '2 previews' }))
  expect(screen.getByText('localhost:5173')).toBeTruthy()
  expect(screen.getByText('localhost:8000')).toBeTruthy()

  act(() => $previewStatusBySession.set({ owner: [a] }))
  expect(screen.getByText('localhost:5173')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /previews/ })).toBeNull()
})
