import type { ModelOptionProvider } from '@hermes/shared'
import { describe, expect, it } from 'vitest'

import { accountInUse, usageSource } from './account-usage-statusbar'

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
})
