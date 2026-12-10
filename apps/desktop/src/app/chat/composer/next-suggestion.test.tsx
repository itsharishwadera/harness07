// @vitest-environment jsdom
// Claude Code's ghost text: after a turn the backend's guess at the next message shows in the
// empty composer, Tab takes it, and it never shows over a typed draft or a running turn.
import { AssistantRuntimeProvider, type ThreadMessageLike, useExternalStoreRuntime } from '@assistant-ui/react'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { HermesConnection } from '@/global'
import { I18nProvider } from '@/i18n'
import { $nextSuggestions, clearSessionSuggestion, setSessionSuggestion } from '@/store/next-suggestion'
import { $connection, setGatewayState, setSessionsLoading } from '@/store/session'

import { composerPlainText, RICH_INPUT_SLOT } from './rich-editor'
import type { ChatBarState } from './types'

import { ChatBar } from './index'

const state: ChatBarState = {
  model: { canSwitch: false, model: '', provider: '' },
  tools: { enabled: false, label: '' },
  voice: { enabled: false, active: false }
}

function Harness({ busy = false, sid }: { busy?: boolean; sid: string }) {
  const runtime = useExternalStoreRuntime({
    convertMessage: (message: ThreadMessageLike) => message,
    isRunning: false,
    messages: [] as ThreadMessageLike[],
    onNew: async () => {}
  })

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <MemoryRouter>
        <I18nProvider configClient={null} initialLocale="en">
          <ChatBar
            busy={busy}
            disabled={false}
            gateway={null}
            onCancel={vi.fn()}
            onSteer={vi.fn(async () => true)}
            onSubmit={vi.fn(async () => true)}
            profile="work"
            queueSessionKey={`stored-${sid}`}
            sessionId={sid}
            state={state}
          />
        </I18nProvider>
      </MemoryRouter>
    </AssistantRuntimeProvider>
  )
}

const settle = (ms = 0) => act(() => new Promise<void>(resolve => window.setTimeout(resolve, ms)))

function mount(sid: string, busy = false) {
  const rendered = render(<Harness busy={busy} sid={sid} />)
  const editor = rendered.container.querySelector<HTMLElement>(`[data-slot="${RICH_INPUT_SLOT}"]`)!
  editor.tabIndex = 0

  return { editor, rerender: (next: boolean) => act(() => rendered.rerender(<Harness busy={next} sid={sid} />)) }
}

async function pressTab(editor: HTMLElement) {
  let notPrevented = true
  await act(async () => {
    editor.focus()
    notPrevented = fireEvent.keyDown(editor, { key: 'Tab' })
  })
  await settle(50)

  return !notPrevented
}

beforeEach(() => {
  $nextSuggestions.set({})
  setSessionsLoading(false)
  setGatewayState('open')
  $connection.set({ mode: 'local', wsUrl: 'ws://localhost/api/ws?native_dial=unminted' } as HermesConnection)
})

afterEach(cleanup)

describe('next-message suggestion', () => {
  it('shows in the empty box and Tab puts it in the composer', async () => {
    const { editor } = mount('rt-1')
    act(() => setSessionSuggestion('rt-1', 'Run the tests again'))
    await settle()

    expect(editor.getAttribute('data-placeholder')).toBe('Run the tests again')
    expect(editor.hasAttribute('data-suggestion')).toBe(true)

    expect(await pressTab(editor)).toBe(true)
    expect(composerPlainText(editor)).toBe('Run the tests again')
  })

  it('is not offered while a turn runs, and Tab is left alone without one', async () => {
    const { editor, rerender } = mount('rt-3', true)
    act(() => setSessionSuggestion('rt-3', 'Run the tests again'))
    await settle()

    expect(editor.getAttribute('data-placeholder')).not.toBe('Run the tests again')
    expect(await pressTab(editor)).toBe(false)

    rerender(false)
    act(() => clearSessionSuggestion('rt-3'))
    await settle()
    expect(editor.hasAttribute('data-suggestion')).toBe(false)
    expect(await pressTab(editor)).toBe(false)
    expect(composerPlainText(editor)).toBe('')
  })

  it('belongs to its own session', () => {
    setSessionSuggestion('rt-2', 'Deploy it')
    setSessionSuggestion('rt-1', '  ')

    expect($nextSuggestions.get()).toEqual({ 'rt-2': 'Deploy it' })
  })
})
