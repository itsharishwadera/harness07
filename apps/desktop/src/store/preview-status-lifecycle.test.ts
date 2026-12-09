import { afterEach, expect, it, vi } from 'vitest'

import {
  $previewStatusBySession,
  clearPreviewArtifacts,
  dismissPreviewArtifact,
  recordPreviewArtifact
} from './preview-status'
import { dropTilesForProfile, migrateTilesForProfile, recordSessionEventScope } from './session-states'

afterEach(() => {
  vi.restoreAllMocks()
  $previewStatusBySession.set({})
  window.localStorage.clear()
})

it('moves local dismissals on rename and removes only the deleted owner', async () => {
  for (const [runtime, connectionId] of [
    ['rename-local', 'local'],
    ['rename-remote', 'remote']
  ]) {
    recordSessionEventScope({ session_id: runtime, connectionId, profile: 'before-rename' })
    recordPreviewArtifact(runtime, 'http://localhost:5173/rename.html', '/work', 'rename-stored')
    dismissPreviewArtifact(runtime, 'http://localhost:5173/rename.html', 'rename-stored')
  }

  await migrateTilesForProfile('before-rename', 'after-rename')
  recordSessionEventScope({ session_id: 'rename-new', connectionId: 'local', profile: 'after-rename' })
  recordPreviewArtifact('rename-new', 'http://localhost:5173/rename.html', '/work', 'rename-stored')
  recordPreviewArtifact('rename-remote', 'http://localhost:5173/rename.html', '/work', 'rename-stored')
  expect($previewStatusBySession.get()['rename-new']).toBeUndefined()
  expect($previewStatusBySession.get()['rename-remote']).toBeUndefined()
  dropTilesForProfile('after-rename')
  recordPreviewArtifact('rename-new', 'http://localhost:5173/rename.html', '/work', 'rename-stored')
  recordPreviewArtifact('rename-remote', 'http://localhost:5173/rename.html', '/work', 'rename-stored')
  expect($previewStatusBySession.get()['rename-new']).toHaveLength(1)
  expect($previewStatusBySession.get()['rename-remote']).toBeUndefined()
})

it('keeps a close effective in memory when storage writes fail', () => {
  recordSessionEventScope({ session_id: 'quota', connectionId: 'local', profile: 'quota' })
  recordPreviewArtifact('quota', 'http://localhost:5173/quota.html', '/work', 'quota-stored')

  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('quota')
  })

  dismissPreviewArtifact('quota', 'http://localhost:5173/quota.html', 'quota-stored')
  clearPreviewArtifacts('quota')
  recordPreviewArtifact('quota', 'http://localhost:5173/quota.html', '/work', 'quota-stored')
  expect($previewStatusBySession.get().quota).toBeUndefined()
  write.mockRestore()
})

it('honors a durable close after module reload', async () => {
  recordSessionEventScope({ session_id: 'before-reload', connectionId: 'local', profile: 'persist' })
  recordPreviewArtifact('before-reload', 'http://localhost:5173/saved.html', '/work', 'persist-stored')
  dismissPreviewArtifact('before-reload', 'http://localhost:5173/saved.html', 'persist-stored')
  vi.resetModules()
  const fresh = await import('./preview-status')
  const { recordSessionEventScope: scope } = await import('./session-states')
  scope({ session_id: 'after-reload', connectionId: 'local', profile: 'persist' })
  fresh.recordPreviewArtifact('after-reload', 'http://localhost:5173/saved.html', '/work', 'persist-stored')
  expect(fresh.$previewStatusBySession.get()['after-reload']).toBeUndefined()
})
