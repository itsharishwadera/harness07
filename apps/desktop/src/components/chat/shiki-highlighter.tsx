'use client'

import type { SyntaxHighlighterProps } from '@assistant-ui/react-streamdown'
import { type FC, lazy, Suspense, useMemo } from 'react'

import { hasHttpUrlHost } from '@/app/chat/composer/url-refs'
import { referenceRe, unquoteReferenceValue } from '@/components/assistant-ui/reference-kinds'
import { CodeCard, CodeCardBody } from '@/components/chat/code-card'
import { ExpandableBlock } from '@/components/chat/expandable-block'
// Theme constants live in shiki-config (dependency-free) so the lazy shiki
// chunk can import them without pulling this module into the shiki bundle.
import { SHIKI_COLOR_REPLACEMENTS } from '@/components/chat/shiki-config'
import { CopyButton } from '@/components/ui/copy-button'
import { useI18n } from '@/i18n'
import { runnableShellCommand } from '@/lib/code-run'
import { hostHas } from '@/lib/host-capabilities'
import { isLikelyProseCodeBlock } from '@/lib/markdown-code'
import { cn } from '@/lib/utils'

import { CodeRunOutput, RunCodeButton } from './code-run'
import type { CachedShikiBlockProps } from './shiki-block'
import { isChunkLoadError, ShikiChunkBoundary } from './shiki-chunk-boundary'
import { PlainShiki } from './shiki-plain'
export { SHIKI_COLOR_REPLACEMENTS, SHIKI_THEME } from '@/components/chat/shiki-config'

/**
 * Streamdown's code adapter renders header + body as inline siblings, so we
 * own the wrapping `<CodeCard>` here and neutralize the upstream
 * `data-streamdown="code-block"` chrome from styles.css. The card is
 * background-only — no header row, no language label — so a fence reads as a
 * tinted slab of the reply; copy is a hover-reveal control in the corner.
 *
 * That control is inset 16px rather than hugging the corner: the card's
 * scroller (`ExpandableBlock` / `CodeCardBody`) spans its full width and
 * carries `.scrollbar-overlay`, which hands the card's right edge back to the
 * platform's scrollbar lane (~15px macOS classic with a mouse attached, ~17px
 * Windows) rather than the app's themed 4px gutter. A 6px inset sat on the
 * bar it floats over. 16px clears macOS's lane with the control's outer box
 * and puts the 12px icon (same size as the log-tail copy control) 20px out.
 *
 * The heavy lifting lives in the lazy `shiki-block` chunk (full bundle so all
 * `bundledLanguages` work; theme switches follow the document `color-scheme`
 * via `defaultColor="light-dark()"`), and its output is cached by content so
 * warm-session switches never re-tokenize unchanged blocks (#95595).
 */
interface HermesSyntaxHighlighterProps extends SyntaxHighlighterProps {
  defer?: boolean
  /** In a live session: a one-line shell fence gets Run beside Copy. */
  runnable?: boolean
}

const MAX_HIGHLIGHT_CHARS = 150_000
const MAX_HIGHLIGHT_LINES = 3_000
const CHUNK_LINES = 200
const EST_LINE_PX = 16

// A rejected `import('./shiki-block')` re-throws at render time, past
// Suspense (which only covers the pending state), to the nearest boundary —
// for chat messages that's `markdown-render` (markdown-text.tsx), whose
// fallback degrades the WHOLE reply to a raw-Markdown panel because one fence
// couldn't load its highlighter (#95995: 229 such catches in the reporter's
// desktop.log, all `Failed to fetch dynamically imported module:
// …shiki-block-Dcm1B2nM.js`). Chunk-load failures get exactly one retry —
// some are transient (renderer suspending mid-fetch, asar unpack racing the
// first highlight) — and ShikiChunkBoundary below degrades any persistent
// failure to plain code instead of letting it take the message down.
function importShikiBlock() {
  return import('./shiki-block').catch((error: unknown) => {
    if (isChunkLoadError(error)) {
      return import('./shiki-block')
    }

    throw error
  })
}

// shiki (and through it the multi-MB grammar/theme/wasm bundle) is the
// heaviest dependency in the renderer. `shiki-block.tsx` is its only static
// importer, so this lazy() is the single seam that keeps shiki out of the
// entry chunk — it loads on the first highlighted code block, not at boot.
// The lazy module is cache-aware (#95595): unchanged blocks paint from a
// content-keyed cache instead of re-tokenizing on every mount.
const ShikiBlock = lazy(importShikiBlock)

/** Suspends on first use and renders the code as plain preformatted text
 *  until the shiki chunk arrives. Highlighted output is cached by
 *  (theme, language, code), so revisits never re-tokenize (#95595).
 *
 *  A chunk that fails to LOAD (as opposed to render) is caught locally: the
 *  fence degrades to the same plain block the Suspense fallback shows, the
 *  warn in ShikiChunkBoundary keeps desktop.log diagnosable, and the rest of
 *  the message keeps rendering through Streamdown (#95995). */
export const LazyShiki: FC<CachedShikiBlockProps> = ({ language, code, theme, colorReplacements }) => (
  <ShikiChunkBoundary fallback={<PlainShiki code={code} />}>
    <Suspense fallback={<PlainShiki code={code} />}>
      <ShikiBlock code={code} colorReplacements={colorReplacements} language={language} theme={theme} />
    </Suspense>
  </ShikiChunkBoundary>
)

export function exceedsHighlightBudget(code: string): boolean {
  if (code.length > MAX_HIGHLIGHT_CHARS) {
    return true
  }

  let lines = 1
  let idx = code.indexOf('\n')

  while (idx !== -1) {
    if ((lines += 1) > MAX_HIGHLIGHT_LINES) {
      return true
    }

    idx = code.indexOf('\n', idx + 1)
  }

  return false
}

interface CodeChunk {
  text: string
  lines: number
}

export function chunkByLines(code: string, perChunk: number): CodeChunk[] {
  const lines = code.split('\n')

  if (lines.length <= perChunk) {
    return [{ text: code, lines: lines.length }]
  }

  const chunks: CodeChunk[] = []

  for (let i = 0; i < lines.length; i += perChunk) {
    const slice = lines.slice(i, i + perChunk)
    chunks.push({ text: slice.join('\n'), lines: slice.length })
  }

  return chunks
}

const PlainCode: FC<{ code: string }> = ({ code }) => {
  const chunks = useMemo(() => chunkByLines(code, CHUNK_LINES), [code])

  if (chunks.length === 1) {
    return <code className="block whitespace-pre">{code}</code>
  }

  return (
    <>
      {chunks.map((chunk, index) => (
        <code
          className="block whitespace-pre [content-visibility:auto]"
          key={index}
          style={{ containIntrinsicSize: `auto ${chunk.lines * EST_LINE_PX}px` }}
        >
          {chunk.text}
        </code>
      ))}
    </>
  )
}

/** Convert URL references back to literal URLs for code-block clipboard text. */
export function copyableCodeText(code: string): string {
  return code.replace(referenceRe(), (directive, kind: string, value: string) => {
    const url = unquoteReferenceValue(value)

    return kind === 'url' && hasHttpUrlHost(url) ? url : directive
  })
}

export const SyntaxHighlighter: FC<HermesSyntaxHighlighterProps> = ({
  components: { Pre },
  language,
  code,
  defer = false,
  runnable = false
}) => {
  const { t } = useI18n()
  // Preserve the parser payload for both display and copy, including whitespace.
  const content = code ?? ''

  // Streaming may hand us empty/incomplete fences — render nothing rather
  // than a transient empty card.
  if (!content.trim()) {
    return null
  }

  if (isLikelyProseCodeBlock(language, content)) {
    return <div className="aui-prose-fence whitespace-pre-wrap wrap-anywhere text-foreground">{content}</div>
  }

  const plain = defer || exceedsHighlightBudget(content)
  // Run needs a terminal to type into and a finished fence to read.
  const runCommand = runnable && !defer && window.hermesDesktop?.terminal ? runnableShellCommand(language, content) : null

  const card = (
    <CodeCard
      className="w-fit rounded-[0.5rem] border border-(--ui-stroke-tertiary) bg-(--ui-bg-elevated) [--expandable-fade-from:var(--ui-bg-elevated)]"
      data-streaming={defer ? 'true' : undefined}
    >
      {/* Claude Code's corner buttons: always shown, not only on hover. */}
      <div className="absolute right-[0.4375rem] top-[0.4375rem] z-10 flex gap-0.5" data-slot="code-actions">
        {runCommand && <RunCodeButton command={runCommand} />}
        <CopyButton
          appearance="inline"
          className="size-7 justify-center gap-0 rounded-[0.5rem] px-0"
          iconClassName="size-3.5"
          label={t.assistant.tool.copyCode}
          showLabel={false}
          text={() => copyableCodeText(content)}
        />
      </div>
      <CodeCardBody
        className={cn(
          'text-[length:calc(0.8125rem*var(--conversation-text-scale,1))] leading-[calc(1.1875rem*var(--conversation-text-scale,1))] [&_pre]:py-3 [&_pre]:pl-3 [&_pre]:leading-[inherit]',
          runCommand ? '[&_pre]:pr-[4.5rem]' : '[&_pre]:pr-10'
        )}
      >
        <ExpandableBlock>
          {/* In the browser host the fence is sized to its longest line, so
              ExpandableBlock scrolls it sideways in place and draws its fade.
              Native Desktop keeps main's fence, whose <pre> scrolls itself. */}
          <Pre
            className={
              hostHas('sidewaysCodeFences')
                ? 'aui-shiki m-0 min-w-max bg-transparent p-0'
                : 'aui-shiki m-0 overflow-hidden bg-transparent p-0'
            }
          >
            {plain ? (
              <PlainCode code={content} />
            ) : (
              <LazyShiki code={content} colorReplacements={SHIKI_COLOR_REPLACEMENTS} language={language || 'text'} />
            )}
          </Pre>
        </ExpandableBlock>
      </CodeCardBody>
    </CodeCard>
  )

  if (!runCommand) {
    return card
  }

  // The card under the block is as wide as the block (never wider: its own
  // width is zero and it stretches to the column the block sets).
  return (
    <div className="grid w-fit max-w-full gap-1.5" data-slot="code-run-block">
      {card}
      <CodeRunOutput command={runCommand} />
    </div>
  )
}
