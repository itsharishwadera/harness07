import type { ThreadMessage } from '@assistant-ui/react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as LocalPreview from '@/lib/local-preview'
import { codeSpanPath, openPathInPreview, pathBases } from '@/lib/path-links'
import type * as PreviewStore from '@/store/preview'
import { openPreview } from '@/store/preview'
import { $toolDisclosureStates, setHideCodeDiffs, setToolViewMode } from '@/store/tool-view'

import { MarkdownTextContent } from './markdown-text'
import { assistantMessage, stubThreadEnvironment, stubThreadViewportSize, ThreadRuntime } from './test-utils'
import { Thread } from './thread'

const resolved = vi.hoisted(() => ({ calls: [] as Array<[string, string | undefined]>, missing: new Set<string>() }))

vi.mock('@/lib/local-preview', async importOriginal => ({
  ...(await importOriginal<typeof LocalPreview>()),
  normalizeOrLocalPreviewTarget: vi.fn(async (path: string, cwd?: string) => {
    resolved.calls.push([path, cwd])

    return resolved.missing.has(path)
      ? null
      : { kind: 'file', label: path.split('/').pop(), path, previewKind: 'text', source: path, url: `file://${path}` }
  })
}))

vi.mock('@/store/preview', async importOriginal => ({
  ...(await importOriginal<typeof PreviewStore>()),
  openPreview: vi.fn()
}))

stubThreadEnvironment()
stubThreadViewportSize()

beforeEach(() => {
  resolved.calls.length = 0
  resolved.missing.clear()
  vi.mocked(openPreview).mockClear()
  $toolDisclosureStates.set({})
  setHideCodeDiffs(false)
  setToolViewMode('product')
})

afterEach(cleanup)

describe('codeSpanPath', () => {
  it('reads file paths, with or without a line suffix', () => {
    expect(codeSpanPath('dispatch/labels.py')).toBe('dispatch/labels.py')
    expect(codeSpanPath('src/app.ts:42')).toBe('src/app.ts')
    expect(codeSpanPath('src/app.ts:42:7')).toBe('src/app.ts')
    expect(codeSpanPath('app.py')).toBe('app.py')
    expect(codeSpanPath('./templates/index.html')).toBe('./templates/index.html')
    expect(codeSpanPath('C:\\work\\shop\\app.py')).toBe('C:\\work\\shop\\app.py')
    expect(codeSpanPath('/home/me/notes.md')).toBe('/home/me/notes.md')
  })

  it('leaves code that only looks dotted alone', () => {
    for (const code of ['os.path', 'example.com', 'v1.0.1', 'np.array()', 'npm run build', 'https://x.dev/a.js', '.env']) {
      expect(codeSpanPath(code)).toBeNull()
    }
  })
})

describe('pathBases', () => {
  const call = (args: unknown) => ({ type: 'tool-call', args })

  it('tries the cwd first, then the folders the tools touched, nearest first, up to the cwd', () => {
    // Tool calls in order: setup.bat first, then app.py, then a command in /srv/site.
    const parts = [
      call({ path: String.raw`C:\Users\me\shop\installer\setup.bat` }),
      call(JSON.stringify({ path: String.raw`C:\Users\me\shop\app.py` })),
      call({ command: 'npm test', workdir: '/srv/site' }),
      { type: 'text', text: String.raw`C:\elsewhere\x.py` }
    ]

    expect(pathBases(String.raw`C:\Users\me`, parts)).toEqual([
      String.raw`C:\Users\me`,
      '/srv/site',
      String.raw`C:\Users\me\shop`,
      String.raw`C:\Users\me\shop\installer`
    ])
  })

  it('never offers a drive or filesystem root', () => {
    expect(pathBases(null, [call({ path: String.raw`C:\top.py` }), call({ path: '/top.py' })])).toEqual([])
  })
})

describe('openPathInPreview', () => {
  it('opens a relative mention from the first folder that has it', async () => {
    resolved.missing.add(String.raw`C:\Users\me\README.md`)
    await openPathInPreview('README.md', [String.raw`C:\Users\me`, String.raw`C:\Users\me\shop`], 'unavailable')

    expect(resolved.calls.map(([path]) => path)).toEqual([
      String.raw`C:\Users\me\README.md`,
      String.raw`C:\Users\me\shop\README.md`
    ])
    expect(vi.mocked(openPreview).mock.calls[0][0]).toMatchObject({ path: String.raw`C:\Users\me\shop\README.md` })
  })
})

describe('path links in answers', () => {
  it('opens a mentioned file in the side panel, without its line suffix', async () => {
    const { container } = render(
      <MarkdownTextContent isRunning={false} text={'Fixed it in `dispatch/labels.py:12`; see `os.path`.'} />
    )

    const links = container.querySelectorAll('[data-path-link]')
    expect(links).toHaveLength(1)
    expect(links[0].textContent).toBe('dispatch/labels.py:12')

    fireEvent.click(links[0])
    await waitFor(() => expect(openPreview).toHaveBeenCalledTimes(1))
    expect(resolved.calls[0][0]).toBe('dispatch/labels.py')
    expect(vi.mocked(openPreview).mock.calls[0][0]).toMatchObject({ path: 'dispatch/labels.py' })
  })

  it('opens nothing for a path that is not there', async () => {
    resolved.missing.add('gone.py')
    render(<MarkdownTextContent isRunning={false} text={'Removed `gone.py`.'} />)

    fireEvent.click(screen.getByText('gone.py'))
    await waitFor(() => expect(resolved.calls).toHaveLength(1))
    expect(openPreview).not.toHaveBeenCalled()
  })
})

describe('edit rows', () => {
  const diff = '--- a/demo.ts\n+++ b/demo.ts\n@@ -1 +1,2 @@\n-beforeEdit\n+afterEdit\n+addedLine'

  const editMessage = (result: unknown): ThreadMessage =>
    ({
      ...assistantMessage(),
      content: [
        {
          type: 'tool-call',
          toolCallId: 'edit-1',
          toolName: 'patch',
          args: { path: '/repo/demo.ts' },
          argsText: '{}',
          result
        }
      ]
    }) as ThreadMessage

  it('open the edited file in the side panel and keep the row click for the diff', async () => {
    const { container } = render(
      <ThreadRuntime messages={[editMessage({ success: true, path: '/repo/demo.ts', inline_diff: diff })]}>
        <Thread />
      </ThreadRuntime>
    )

    await waitFor(() => expect(container.querySelector('[data-tool-row][data-edit-row]')).not.toBeNull())
    const row = container.querySelector('[data-tool-row]')!

    fireEvent.click(row.querySelector('[data-slot="tool-open-file"]')!)
    await waitFor(() => expect(openPreview).toHaveBeenCalledTimes(1))
    expect(vi.mocked(openPreview).mock.calls[0][0]).toMatchObject({ path: '/repo/demo.ts' })
    // The panel open is not a disclosure toggle.
    expect(row.hasAttribute('data-tool-open')).toBe(false)
  })

  it('offer no open on a failed edit', async () => {
    const { container } = render(
      <ThreadRuntime messages={[editMessage({ success: false, error: 'File is read-only' })]}>
        <Thread />
      </ThreadRuntime>
    )

    await waitFor(() => expect(container.querySelector('[data-tool-row]')).not.toBeNull())
    expect(container.querySelector('[data-slot="tool-open-file"]')).toBeNull()
  })
})
