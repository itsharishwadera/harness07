import { describe, expect, it } from 'vitest'

import { brandGreeting } from './brand-greeting'

describe('brandGreeting', () => {
  it('shows the scripted onboarding greeting under the harness07 name', () => {
    expect(brandGreeting("Hi, I'm Hermes. Let's set things up for you. Then we'll get something cool done.")).toBe(
      "Hi, I'm harness07. Let's set things up for you. Then we'll get something cool done."
    )
    expect(brandGreeting('你好，我是 Hermes。我们先帮你把一切设置好，然后一起做点很酷的事。')).toBe(
      '你好，我是 harness07。我们先帮你把一切设置好，然后一起做点很酷的事。'
    )
  })

  it('leaves every other message untouched, even one that mentions Hermes', () => {
    const answer = 'Hermes Agent is the backend this app talks to.'
    expect(brandGreeting(answer)).toBe(answer)
    expect(brandGreeting("Hi, I'm Hermes.")).toBe("Hi, I'm Hermes.")
  })

  it('keeps a still-streaming prefix of the greeting unchanged', () => {
    expect(brandGreeting("Hi, I'm Hermes. Let's")).toBe("Hi, I'm Hermes. Let's")
  })
})
