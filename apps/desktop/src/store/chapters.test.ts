import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => {
  let messages: any[] = []
  const gateway = { request: vi.fn(async (..._args: any[]): Promise<unknown> => ({ row_id: 7, chapter: 'Setup' })) }

  return {
    gateway,
    messages: {
      get: () => messages,
      set: (next: any[]) => {
        messages = next
      }
    },
    notifyError: vi.fn(),
    requestForOwnedSession: vi.fn(
      async (_sid: string, request: typeof gateway.request, method: string, params: Record<string, unknown>) =>
        request(method, params)
    )
  }
})

vi.mock('@/i18n', () => ({ translateNow: (key: string) => key }))
vi.mock('@/store/gateway', () => ({ $gateway: { get: () => state.gateway } }))
vi.mock('@/store/notifications', () => ({ notifyError: state.notifyError }))
vi.mock('@/store/session-states', () => ({ requestForOwnedSession: state.requestForOwnedSession }))
vi.mock('@/store/session', () => ({
  $messages: state.messages,
  setMessages: (update: (messages: any[]) => any[]) => state.messages.set(update(state.messages.get()))
}))

import { chapterTitleFromText, setMessageChapter } from '@/store/chapters'

beforeEach(() => {
  state.messages.set([{ id: 'a1', role: 'assistant', parts: [] }])
  state.gateway.request.mockClear()
  state.notifyError.mockClear()
})

describe('chapterTitleFromText', () => {
  it('takes the first line of prose, markdown stripped', () => {
    expect(chapterTitleFromText('## **Setting up** the `db`\n\nMore text')).toBe('Setting up the db')
    expect(chapterTitleFromText('```sh\nnpm i\n```\n- [Read the docs](https://x.test)')).toBe('Read the docs')
    expect(chapterTitleFromText('   \n')).toBe('')
  })

  it('cuts a long line to a table-of-contents length', () => {
    const title = chapterTitleFromText('word '.repeat(40))

    expect(title.length).toBeLessThanOrEqual(80)
    expect(title.endsWith('…')).toBe(true)
  })
})

describe('setMessageChapter', () => {
  it('pins a live reply through the newest assistant row and learns its row id', async () => {
    await setMessageChapter({ id: 'a1', role: 'assistant' }, 'Setup', 'sess-1')

    expect(state.gateway.request).toHaveBeenCalledWith('message.chapter', {
      session_id: 'sess-1',
      newest_role: 'assistant',
      title: 'Setup'
    })
    expect(state.messages.get()[0]).toMatchObject({ id: 'a1', chapter: 'Setup', rowId: 7 })
  })

  it('unpins by row id', async () => {
    state.messages.set([{ id: 'a1', role: 'assistant', parts: [], rowId: 7, chapter: 'Setup' }])
    state.gateway.request.mockResolvedValueOnce({ row_id: 7, chapter: null })

    await setMessageChapter({ id: 'a1', role: 'assistant', rowId: 7 }, null, 'sess-1')

    expect(state.gateway.request).toHaveBeenCalledWith('message.chapter', { session_id: 'sess-1', row_id: 7, title: null })
    expect(state.messages.get()[0].chapter).toBeUndefined()
  })

  it('rolls a refused pin back and says so', async () => {
    state.gateway.request.mockRejectedValueOnce(new Error('message not found in this session'))

    await setMessageChapter({ id: 'a1', role: 'assistant', rowId: 7 }, 'Setup', 'sess-1')

    expect(state.messages.get()[0].chapter).toBeUndefined()
    expect(state.notifyError).toHaveBeenCalledTimes(1)
  })
})
