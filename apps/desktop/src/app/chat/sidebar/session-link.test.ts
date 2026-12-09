import { describe, expect, it } from 'vitest'

import { routeSessionId } from '@/app/routes'
import { pathFromHermesDeepLink } from '@/lib/hermes-open-target'

import { sessionLink } from './session-link'

// The copied link is only worth anything if the app's own link handling takes
// it back to the same session: these run it through the real resolvers.
describe('sessionLink', () => {
  it('native: hermes://open/<id> resolves through the deep-link handler to the session route', () => {
    const url = new URL(sessionLink('20261209_101500_ab12cd', { kind: 'native' }))
    const path = pathFromHermesDeepLink(url.hostname, decodeURIComponent(url.pathname.slice(1)))

    expect(url.protocol).toBe('hermes:')
    expect(path && routeSessionId(path)).toBe('20261209_101500_ab12cd')
  })

  it('browser: the Webapp address with the session hash route', () => {
    const link = sessionLink('20261209_101500_ab12cd', {
      kind: 'browser',
      origin: 'http://127.0.0.1:9120',
      pathname: '/'
    })

    const url = new URL(link)

    expect(`${url.origin}${url.pathname}`).toBe('http://127.0.0.1:9120/')
    expect(routeSessionId(url.hash.slice(1))).toBe('20261209_101500_ab12cd')
  })
})
