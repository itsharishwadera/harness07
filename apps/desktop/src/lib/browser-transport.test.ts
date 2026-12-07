import { afterEach, describe, expect, it, vi } from 'vitest'

import { browserFetch } from './browser-transport'

const bootstrap = { authRequired: true, basePath: '', privateSession: false, token: 'session' }

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('browserFetch deadline', () => {
  it('rejects a request past its deadline with a timeout naming the route', async () => {
    vi.useFakeTimers()
    // A server that never answers: the only way out is the abort.
    vi.stubGlobal(
      'fetch',
      (_url: URL, init: RequestInit) =>
        new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason)))
    )

    const pending = browserFetch(bootstrap, { path: '/api/messaging/platforms', timeoutMs: 30_000 })

    const settled = expect(pending).rejects.toMatchObject({
      message: 'harness07 took longer than 30s to answer /api/messaging/platforms',
      name: 'TimeoutError'
    })

    await vi.advanceTimersByTimeAsync(30_000)
    await settled
  })
})
