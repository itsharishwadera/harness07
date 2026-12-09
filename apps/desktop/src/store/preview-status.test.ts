import { beforeEach, describe, expect, it } from 'vitest'

import { rescopeConnectionScopedStores } from '@/lib/connection-scoped'

import {
  $previewStatusBySession,
  clearPreviewArtifacts,
  dismissPreviewArtifact,
  recordPreviewArtifact
} from './preview-status'
import { recordSessionEventScope } from './session-states'

beforeEach(() => {
  window.localStorage.clear()
  $previewStatusBySession.set({})
})

describe('recordPreviewArtifact', () => {
  it('appends new targets newest-last and is idempotent', () => {
    recordPreviewArtifact('s1', 'http://localhost:5173/a/index.html', '/work')
    recordPreviewArtifact('s1', 'http://localhost:5173/a/about.html', '/work')
    recordPreviewArtifact('s1', 'http://localhost:5173/a/index.html', '/work')

    expect($previewStatusBySession.get().s1.map(i => i.id)).toEqual(['http://localhost:5173/a/index.html', 'http://localhost:5173/a/about.html'])
  })

  it('caps the list and derives a label', () => {
    for (const n of [1, 2, 3, 4, 5]) {
      recordPreviewArtifact('s1', `http://localhost:5173/a/p${n}.html`, '/work')
    }

    const list = $previewStatusBySession.get().s1
    expect(list).toHaveLength(4)
    expect(list[0].id).toBe('http://localhost:5173/a/p2.html')
    expect(list[3].label).toBe('p5.html')
  })

  it('dismiss and clear remove rows', () => {
    recordPreviewArtifact('s1', 'http://localhost:5173/a/index.html', '/work')
    recordPreviewArtifact('s1', 'http://localhost:5173/a/about.html', '/work')
    dismissPreviewArtifact('s1', 'http://localhost:5173/a/index.html')
    expect($previewStatusBySession.get().s1.map(i => i.id)).toEqual(['http://localhost:5173/a/about.html'])

    clearPreviewArtifacts('s1')
    expect($previewStatusBySession.get().s1).toBeUndefined()
  })

  it('keeps dismissal with the session owner across foreground changes and runtime rebinds', () => {
    const record = (runtime: string, connectionId: string, profile: string) => {
      recordSessionEventScope({ session_id: runtime, connectionId, profile })
      recordPreviewArtifact(runtime, 'http://localhost:5173/report.html', '/work', 'same-stored-id')
    }

    record('owner-a', 'local', 'alpha')
    dismissPreviewArtifact('owner-a', 'http://localhost:5173/report.html', 'same-stored-id')
    $previewStatusBySession.set({})
    rescopeConnectionScopedStores({ mode: 'remote', baseUrl: 'https://other.invalid', profile: 'other' })
    record('owner-a-rebound', 'local', 'alpha')
    record('other-profile', 'local', 'beta')
    record('other-connection', 'remote', 'alpha')
    expect($previewStatusBySession.get()['owner-a-rebound']).toBeUndefined()
    expect($previewStatusBySession.get()['other-profile']).toHaveLength(1)
    expect($previewStatusBySession.get()['other-connection']).toHaveLength(1)
    rescopeConnectionScopedStores({ mode: 'local' })
  })

  it('collects only local dev-server URLs: a file the agent made is a tile under its reply', () => {
    recordPreviewArtifact('files', '/work/one/index.html', '/work')
    recordPreviewArtifact('files', 'file:///work/one/index.html', '/work')
    recordPreviewArtifact('files', 'https://example.com/page', '/work')
    recordPreviewArtifact('files', 'http://127.0.0.1:8000/', '/work')

    expect($previewStatusBySession.get().files.map(item => item.target)).toEqual(['http://127.0.0.1:8000/'])
  })
})
