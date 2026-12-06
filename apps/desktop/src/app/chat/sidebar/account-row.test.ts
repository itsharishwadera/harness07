import { describe, expect, it } from 'vitest'

import { accountShortName } from './account-row'

describe('sidebar account row name', () => {
  it('shows the part of an email before the @, and any other label whole', () => {
    expect(accountShortName('harish@example.com')).toBe('harish')
    expect(accountShortName('anthropic-oauth-1')).toBe('anthropic-oauth-1')
  })
})
