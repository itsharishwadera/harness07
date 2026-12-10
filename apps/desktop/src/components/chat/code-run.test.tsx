// @vitest-environment jsdom
// Claude Code's code-block buttons: Copy always shown; a one-line shell block also gets Run, which
// runs it straight away in the terminal pane and shows what it printed in a card under the block.
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { $terminalInjection, $terminalInjectionCapture, $terminalTakeover } from '@/app/right-sidebar/store'
import { captureRunOutput } from '@/app/right-sidebar/terminal/run-capture'
import { MarkdownTextContent } from '@/components/assistant-ui/markdown-text'
import { $codeRuns } from '@/store/code-runs'

type DataListener = (payload: string, options?: { replay: boolean }) => void

let listeners: DataListener[]

beforeEach(() => {
  listeners = []
  $codeRuns.set({})
  $terminalInjection.set(null)
  $terminalInjectionCapture.set(null)
  $terminalTakeover.set(false)
  window.hermesDesktop = {
    terminal: {
      onData: (_id: string, cb: DataListener) => {
        listeners.push(cb)

        return () => {
          listeners = listeners.filter(listener => listener !== cb)
        }
      },
      onExit: () => () => undefined
    }
  } as unknown as typeof window.hermesDesktop
})

afterEach(() => {
  cleanup()
  delete (window as { hermesDesktop?: unknown }).hermesDesktop
})

const REPLY = ['Check the date:', '', '```powershell', 'Get-Date', '```', '', 'And a script:', '', '```python', 'print(1)', '```'].join(
  '\n'
)

async function renderReply() {
  const view = render(<MarkdownTextContent isRunning={false} text={REPLY} />)

  await waitFor(() => expect(view.container.querySelectorAll('[data-slot="code-card"]')).toHaveLength(2))

  return view
}

describe('code block Run and Copy', () => {
  it('shows Copy on every block and Run only on the one-line shell block', async () => {
    const { container } = await renderReply()
    const [shell, python] = [...container.querySelectorAll('[data-slot="code-card"]')]

    expect(shell!.querySelector('[aria-label="Copy code"]')).not.toBeNull()
    expect(shell!.querySelector('[data-slot="code-run"]')).not.toBeNull()
    expect(python!.querySelector('[aria-label="Copy code"]')).not.toBeNull()
    expect(python!.querySelector('[data-slot="code-run"]')).toBeNull()
    // Always shown, as in Claude Code: no hover-only hiding on the button row.
    expect(container.querySelector('[data-slot="code-actions"] button')?.className).not.toContain('opacity-0')
  })

  it('runs the command in the terminal straight away and shows its output under the block', async () => {
    const { container } = await renderReply()

    act(() => {
      fireEvent.click(container.querySelector('[data-slot="code-run"]')!)
    })

    expect($terminalTakeover.get()).toBe(true)
    expect($terminalInjection.get()).toBe('Get-Date')
    expect($terminalInjectionCapture.get()).toBe('Get-Date')
    expect(container.querySelector('[data-slot="code-run-output"]')?.textContent).toContain('Running')

    // The terminal pane sends it and follows what the shell prints.
    act(() => captureRunOutput('pty-1', 'Get-Date'))
    act(() => listeners.forEach(cb => cb('PS C:\\work> Get-Date\r\n\r\n10 December 2026 07:55:53\r\n\r\nPS C:\\work> ')))

    expect(container.querySelector('[data-slot="code-run-output"] pre')?.textContent).toBe('10 December 2026 07:55:53')
    expect(listeners).toHaveLength(0)
  })

  it('has no Run where there is no terminal', async () => {
    delete (window as { hermesDesktop?: unknown }).hermesDesktop
    const { container } = await renderReply()

    expect(container.querySelector('[data-slot="code-run"]')).toBeNull()
  })
})
