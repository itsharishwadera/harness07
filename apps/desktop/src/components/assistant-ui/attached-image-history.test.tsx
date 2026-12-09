// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { chatMessageText, toChatMessages } from '@/lib/chat-messages'

import { DirectiveContent } from './directive-text'

const CACHE_PATH =
  'C:\\Users\\me\\AppData\\Local\\hermes\\cache\\documents\\native-inputs\\458f\\dashboard_20261207_desktop-upload.png'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// A turn whose content also carries an injected note: the stored row reads
// "ask\n\n[Image attached at: …]\n[screenshot]\n[System: The skills available …]",
// so the native-suffix parser cannot see the markers and the whole text,
// cache path and system note included, painted in the user's bubble.
describe('a user turn with an attached image', () => {
  const note =
    '[System: The skills available in this conversation changed after its system prompt was built.\n' +
    'Now available (load with skill_view(name) when relevant):\n    - local-business-app: Build LAN tools.]'

  const stored = {
    content: `i forgot my password\n\n[Image attached at: ${CACHE_PATH}]\n[screenshot]\n${note}`,
    display_metadata: { typed_ask: `i forgot my password\n\n[Image attached at: ${CACHE_PATH}]` },
    role: 'user' as const,
    row_id: 387,
    timestamp: 1
  }

  it('shows what the user typed, with the image as an attachment, never the note or the path', () => {
    const [message] = toChatMessages([stored])

    expect(chatMessageText(message)).toBe('i forgot my password')
    expect(message.attachmentRefs).toEqual([`@image:${CACHE_PATH}`])
  })

  it('keeps durable content untouched for the model', () => {
    toChatMessages([stored])

    expect(stored.content).toContain('[System: The skills available')
  })
})

describe('an attached image whose file is gone', () => {
  it('shows a quiet placeholder instead of the cache path', async () => {
    vi.stubGlobal('hermesDesktop', {
      readFileDataUrl: vi.fn(async () => {
        throw new Error('404: {"detail":"File not found"}')
      })
    })

    const { container } = render(<DirectiveContent text={`@image:\`${CACHE_PATH}\``} />)

    await waitFor(() => expect(container.querySelector('[data-slot="aui_directive-image-missing"]')).not.toBeNull())
    expect(container.textContent).not.toContain('native-inputs')
    expect(container.textContent).not.toContain('desktop-upload.png')
  })

  it('settles on the placeholder when the reader reports a missing file without throwing', async () => {
    vi.stubGlobal('hermesDesktop', {
      readFileDataUrl: vi.fn(async () => ({ code: 'ENOENT', error: 'not found', ok: false }))
    })

    const { container } = render(<DirectiveContent text={`@image:\`${CACHE_PATH}\``} />)

    await waitFor(() => expect(container.querySelector('[data-slot="aui_directive-image-missing"]')).not.toBeNull())
  })
})
