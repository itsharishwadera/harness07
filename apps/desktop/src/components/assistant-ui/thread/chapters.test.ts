import { describe, expect, it } from 'vitest'

import { toChatMessages } from '@/lib/chat-messages/hydration'

import { deriveChapters } from './chapters'

describe('deriveChapters', () => {
  it('lists pinned replies in transcript order, each with the user turn that reveals it', () => {
    const chapters = deriveChapters([
      { id: 'u1', role: 'user', rowId: 1 },
      { id: 'a1', role: 'assistant', rowId: 2, chapter: 'Setup' },
      { id: 'u2', role: 'user', rowId: 3 },
      { id: 'a2', role: 'assistant', rowId: 4 },
      { id: 'u3', role: 'user' },
      { id: 'a3', role: 'assistant', chapter: 'Results' }
    ])

    expect(chapters).toEqual([
      { id: 'a1', title: 'Setup', turnId: 'u1', turnRowId: 1 },
      { id: 'a3', title: 'Results', turnId: 'u3', turnRowId: undefined }
    ])
  })

  it('a reply with no user turn before it reveals itself', () => {
    expect(deriveChapters([{ id: 'a0', role: 'assistant', rowId: 9, chapter: 'Intro' }])).toEqual([
      { id: 'a0', title: 'Intro', turnId: 'a0', turnRowId: 9 }
    ])
  })

  it('reads a resumed transcript: the pin stored in display_metadata survives hydration', () => {
    const messages = toChatMessages([
      { role: 'user', content: 'set it up', row_id: 1, timestamp: 1 },
      { role: 'assistant', content: 'Done.', row_id: 2, timestamp: 2, display_metadata: { chapter: 'Setup' } }
    ] as Parameters<typeof toChatMessages>[0])

    expect(deriveChapters(messages).map(chapter => chapter.title)).toEqual(['Setup'])
  })
})
