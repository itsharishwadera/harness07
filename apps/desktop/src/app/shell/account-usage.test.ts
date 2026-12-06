import type { ModelOptionProvider } from '@hermes/shared'
import { describe, expect, it } from 'vitest'

import { accountInUse, accountName, usageSource, usageTone } from './account-usage'

const anthropic: ModelOptionProvider = {
  name: 'Anthropic',
  slug: 'anthropic',
  usage: {
    accounts: [
      { active: false, credential_id: 'a1', id: 'acct-1', label: 'work', state: 'limited' },
      { active: true, credential_id: 'a2', id: 'acct-2', label: 'home', state: 'ready' }
    ]
  }
}

const codex: ModelOptionProvider = {
  name: 'Codex',
  slug: 'openai-codex',
  usage: { windows: [{ label: 'Session', used_percent: 12 }] }
}

describe('account usage source', () => {
  it('follows the provider in use, else the first that reports usage', () => {
    expect(usageSource([codex, anthropic], 'anthropic')?.provider.slug).toBe('anthropic')
    expect(usageSource([codex, anthropic], 'openrouter')?.provider.slug).toBe('openai-codex')
    expect(usageSource([{ name: 'Plain', slug: 'plain' }], 'plain')).toBeNull()
  })

  it('marks the account the backend says is next in line', () => {
    expect(accountInUse(anthropic.usage!.accounts!)?.credential_id).toBe('a2')
  })

  it('names an account by its sign-in email, else its label, else its position', () => {
    const n = (i: number) => `Account ${i}`

    expect(accountName({ email: 'me@example.com', id: 'x', label: 'anthropic-oauth-1', state: 'ready' }, 0, n)).toBe(
      'me@example.com'
    )
    expect(accountName({ id: 'x', label: 'anthropic-oauth-2', state: 'unknown' }, 1, n)).toBe('anthropic-oauth-2')
    expect(accountName({ id: 'x', state: 'unknown' }, 2, n)).toBe('Account 3')
  })

  it('colours a window calm, then amber from 70%, then red from 90%', () => {
    expect([0, 64, 69.9, 70, 75, 89, 90, 100].map(usageTone)).toEqual([
      'low',
      'low',
      'low',
      'mid',
      'mid',
      'mid',
      'high',
      'high'
    ])
  })
})
