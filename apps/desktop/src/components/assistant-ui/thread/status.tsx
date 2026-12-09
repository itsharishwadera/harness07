import { useAuiState } from '@assistant-ui/react'
import { compactNumber } from '@hermes/shared'
import { useStore } from '@nanostores/react'
import { type FC, type ReactNode, useEffect, useMemo, useState } from 'react'

import { useSessionView } from '@/app/chat/session-view'
import { runningToolName } from '@/components/assistant-ui/thread/turn-activity'
import { toolPresentVerb } from '@/components/assistant-ui/tool/run-summary'
import { useElapsedSeconds } from '@/components/chat/activity-timer'
import { ActivityTimerText } from '@/components/chat/activity-timer-text'
import { SCAFFOLD_LABEL_CLASS } from '@/components/chat/scaffold-row'
import { WorkingDots } from '@/components/chat/working-dots'
import { Codicon } from '@/components/ui/codicon'
import { Loader } from '@/components/ui/loader'
import { getLocalModelsStatus } from '@/hermes'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { sessionBackgroundResume } from '@/store/background-delegation'
import { sessionCompacting } from '@/store/compaction'
import { $localModelsEnabled } from '@/store/local-models-flag'
import { sessionAwaitingInput } from '@/store/prompts'
import { parseModelLoadWait, sessionProviderWait } from '@/store/provider-wait'
import { $showReasoning } from '@/store/reasoning-disclosure'
import { $currentModel, $currentProvider } from '@/store/session'
import { type DraftingTool, sessionDraftingTool } from '@/store/tool-drafting'
import { sessionTurnOutputTokens } from '@/store/turn-tokens'
import type { LocalModelLoadProgress } from '@/types/hermes'

// A status line is scaffolding like any other — "Editing" while the model
// drafts a call is the same kind of line as "Explored 3 files" once it has run,
// and reads as one continuous column only if it shares their type and colour.
const StatusRow: FC<{ children: ReactNode; label: string } & React.ComponentPropsWithoutRef<'div'>> = ({
  children,
  label,
  className,
  ...rest
}) => (
  <div
    aria-label={label}
    aria-live="polite"
    className={cn(
      'flex min-w-0 max-w-full items-center gap-1.5 self-start leading-(--conversation-line-height)',
      'text-(--conversation-scaffold-text)',
      className
    )}
    data-conversation-scaffold=""
    role="status"
    {...rest}
  >
    {children}
  </div>
)

// Fixed label while auto-compaction runs — decoupled from backend status text.
const COMPACTION_LABEL = 'Summarizing thread'

const HintText: FC<{ children: ReactNode }> = ({ children }) => (
  <span className={cn(SCAFFOLD_LABEL_CLASS, 'shimmer min-w-0 flex-1 truncate')}>{children}</span>
)

// Provider slug of the managed local server (inventory.py's _local_runtime_row).
const LOCAL_PROVIDER_SLUG = 'llamacpp'

/** Renderer-side load synthesis: poll the local-models status while a turn
 * is busy with NO progress frame from the backend. The backend's wait loop
 * only narrates the MAIN chat request — a model load triggered while the
 * gateway is still initializing, or one consumed by a parallel auxiliary
 * call (title generation autoloads the same model), never gets a frame,
 * and the load looked like nothing was happening. The status route reads
 * the same SSE snapshot, so this bar carries the identical percent. */
function useLocalModelLoad(active: boolean): (LocalModelLoadProgress & { model: string }) | null {
  const model = useStore($currentModel)
  const provider = useStore($currentProvider)
  const [progress, setProgress] = useState<(LocalModelLoadProgress & { model: string }) | null>(null)

  // Behind the --local launch flag, and only while the managed local server
  // is the current provider: a remote model never waits on a local load, so
  // busy turns on it must not poll.
  const enabled = $localModelsEnabled.get() && provider === LOCAL_PROVIDER_SLUG

  useEffect(() => {
    if (!enabled || !active || !model) {
      setProgress(null)

      return
    }

    let cancelled = false
    let timer: number | undefined

    const tick = async () => {
      try {
        const status = await getLocalModelsStatus()
        const entry = status.loading?.[model]

        if (!cancelled) {
          setProgress(entry ? { ...entry, model } : null)
        }
      } catch {
        if (!cancelled) {
          setProgress(null)
        }
      }

      if (!cancelled) {
        timer = window.setTimeout(() => void tick(), 1_500)
      }
    }

    void tick()

    return () => {
      cancelled = true

      if (timer !== undefined) {
        window.clearTimeout(timer)
      }
    }
  }, [enabled, active, model])

  return progress
}

/** Wait hint with a real progress bar for managed-local model loads and
 * prompt processing. The percents come from llama-server itself (per-tensor
 * load callback / live prefill counter, via the gateway's wait frames), so a
 * determinate bar is honest — a 40s cold load or a long prefill reads as
 * visible progress instead of an alarming stall. */
const WaitHint: FC<{ hint: string }> = ({ hint }) => {
  const { t } = useI18n()
  const load = parseModelLoadWait(hint)

  if (!load) {
    return <HintText>{hint}</HintText>
  }

  const label =
    load.kind === 'load' ? t.assistant.thread.loadingLocalModel(load.model) : t.assistant.thread.processingPrompt

  return <ProgressHint label={label} percent={load.percent} />
}

const ProgressHint: FC<{ label: string; percent: null | number }> = ({ label, percent }) => (
  <span className="flex min-w-0 flex-1 items-center gap-2">
    <span className={cn(SCAFFOLD_LABEL_CLASS, 'shimmer min-w-0 shrink truncate')}>{label}</span>
    {percent !== null && (
      <>
        <span className="h-1 w-24 shrink-0 overflow-hidden rounded-full bg-(--ui-bg-tertiary)">
          <span
            className="block h-full rounded-full bg-primary transition-[width] duration-500"
            style={{ width: `${Math.max(2, percent)}%` }}
          />
        </span>
        <span className={cn(SCAFFOLD_LABEL_CLASS, 'shrink-0 tabular-nums')}>{percent}%</span>
      </>
    )}
  </span>
)

/** These indicators render inside whichever transcript mounted them, so every
 *  session-scoped signal comes from that surface's view — a tile must never
 *  show the primary chat's compaction, prompt-wait, or turn timer. */
function useThreadSessionStatus() {
  const view = useSessionView()
  const sessionId = useStore(view.$runtimeId)
  // The same turn-busy the composer's arc border and Stop button read. The
  // message-level `running` flag is a weaker signal: it goes false in the gaps
  // between bubbles (a sealed interim row, a settled turn the backend hasn't
  // finished with), which is exactly when the transcript used to fall silent
  // while the app still said it was working.
  const busy = useStore(view.$busy)
  const turnStartedAt = useStore(view.$turnStartedAt)
  const compacting = useStore(useMemo(() => sessionCompacting(sessionId), [sessionId]))
  const drafting = useStore(useMemo(() => sessionDraftingTool(sessionId), [sessionId]))
  const providerWait = useStore(useMemo(() => sessionProviderWait(sessionId), [sessionId]))
  // A pending clarify / approval / sudo / secret means the turn is paused on the
  // user, not working — so don't resurrect the "thinking" timer while they
  // decide (matches the pet's awaitingInput pose taking priority over busy).
  const awaitingInput = useStore(useMemo(() => sessionAwaitingInput(sessionId), [sessionId]))
  const turnTokens = useStore(useMemo(() => sessionTurnOutputTokens(sessionId), [sessionId]))

  return {
    awaitingInput,
    busy,
    compacting,
    drafting,
    providerWait,
    turnTokens,
    // Epoch ms this surface's turn began, or undefined between turns. The
    // origin for anything measuring the WHOLE turn rather than one phase of
    // it — including the first seconds of a brand-new chat, where the value is
    // seeded at submit and there is no runtime session to key off yet.
    turnStartedAt: turnStartedAt ?? undefined
  }
}

// Long enough that a tool whose arguments arrive in a few frames never gets to
// strobe a label, short enough that a real wait is named almost immediately.
const DRAFTING_REVEAL_MS = 200

/**
 * What to call the wait, if it deserves a name. Compaction outranks a draft —
 * it's rarer, slower, and explains a transcript that looks like it reset.
 */
function useStatusHint(compacting: boolean, drafting: DraftingTool | null, providerWait: string): string {
  const [revealed, setRevealed] = useState(false)
  const name = drafting?.name ?? ''

  useEffect(() => {
    setRevealed(false)

    if (!name) {
      return
    }

    const id = window.setTimeout(() => setRevealed(true), DRAFTING_REVEAL_MS)

    return () => window.clearTimeout(id)
  }, [name])

  if (compacting) {
    return COMPACTION_LABEL
  }

  if (providerWait) {
    return providerWait
  }

  return revealed && name ? toolPresentVerb(name) : ''
}

export const CenteredThreadSpinner: FC = () => {
  const { t } = useI18n()

  return (
    <div
      aria-label={t.assistant.thread.loadingSession}
      className="pointer-events-none absolute inset-0 z-1 grid place-items-center"
      role="status"
    >
      <Loader
        aria-hidden="true"
        className="size-12 text-midground/70"
        pathSteps={220}
        role="presentation"
        strokeScale={0.72}
        type="rose-curve"
      />
    </div>
  )
}

// "• • •  4s · 8.8K tokens · Thinking" (Claude Code's turn footer): the working
// dots, the time, the tokens the turn has generated once there are any, then
// what it is doing (a backend wait hint, a local model load, or plain thinking).
const WorkingRow: FC<{
  elapsed: number
  hint: string
  localLoad: ReturnType<typeof useLocalModelLoad>
  tokens: number
}> = ({ elapsed, hint, localLoad, tokens }) => {
  const { t } = useI18n()

  return (
    <>
      <WorkingDots className="mr-1.5" />
      <ActivityTimerText
        aria-hidden={true}
        className="text-[0.875rem] leading-(--conversation-line-height) tracking-normal text-(--ui-text-tertiary) tabular-nums"
        seconds={elapsed}
      />
      <span aria-hidden className="text-(--ui-text-tertiary)">
        ·
      </span>
      {tokens > 0 && (
        <>
          <span
            className="shrink-0 text-[0.875rem] text-(--ui-text-tertiary) tabular-nums"
            data-slot="aui_turn-tokens"
          >
            {t.assistant.thread.turnTokens(compactNumber(tokens))}
          </span>
          <span aria-hidden className="text-(--ui-text-tertiary)">
            ·
          </span>
        </>
      )}
      {hint ? (
        <WaitHint hint={hint} />
      ) : localLoad ? (
        <ProgressHint label={t.assistant.thread.loadingLocalModel(localLoad.model)} percent={localLoad.percent} />
      ) : (
        <span className="min-w-0 truncate text-[0.875rem] text-(--ui-text-tertiary)">{t.assistant.thread.thinking}</span>
      )}
    </>
  )
}

export const ResponseLoadingIndicator: FC = () => {
  const { t } = useI18n()
  const { compacting, drafting, providerWait, turnStartedAt, turnTokens } = useThreadSessionStatus()
  const elapsed = useElapsedSeconds(true, undefined, turnStartedAt)
  const hint = useStatusHint(compacting, drafting, providerWait)
  // Renderer-synthesized load bar: covers loads the backend's wait loop
  // can't narrate (gateway still initializing, or an auxiliary call — not
  // the main request — triggered the autoload). A real wait frame wins.
  const localLoad = useLocalModelLoad(!hint)

  return (
    <StatusRow data-slot="aui_response-loading" label={hint || t.assistant.thread.loadingResponse}>
      <WorkingRow elapsed={elapsed} hint={hint} localLoad={localLoad} tokens={turnTokens} />
    </StatusRow>
  )
}

// The parent is idle while its delegated children work. Name that wait rather
// than echoing the child's CLI thinking spinner as if this thread were running.
export const BackgroundResumeNotice: FC = () => {
  const { t } = useI18n()
  const view = useSessionView()
  const sessionId = useStore(view.$runtimeId)
  const busy = useStore(view.$busy)
  const resume = useStore(useMemo(() => sessionBackgroundResume(sessionId), [sessionId]))

  if (busy || !resume) {
    return null
  }

  const label = t.assistant.thread.resumeWhenBackgroundDone(resume.count)

  return (
    <StatusRow className="pl-(--message-text-indent)" data-slot="aui_background-resume" label={label}>
      <Codicon name="sync" size="0.875rem" />
      <span className={cn(SCAFFOLD_LABEL_CLASS, 'min-w-0 truncate')}>{label}</span>
    </StatusRow>
  )
}

interface TurnActivityRowProps {
  active: boolean
  elapsed: number
  hint: string
  localLoad: ReturnType<typeof useLocalModelLoad>
  tokens: number
}

const TurnActivityRow: FC<TurnActivityRowProps> = ({ active, elapsed, hint, localLoad, tokens }) => {
  const { t } = useI18n()

  return (
    <StatusRow
      className={cn(!active && 'sr-only')}
      data-slot="aui_turn-activity"
      data-state={active ? 'active' : 'idle'}
      label={active ? hint || t.assistant.thread.thinking : ''}
    >
      {active && <WorkingRow elapsed={elapsed} hint={hint} localLoad={localLoad} tokens={tokens} />}
    </StatusRow>
  )
}

// Tail activity row: Claude Code's turn footer, "1m 55s · 8.8k tokens ·
// Thinking". It stays under the turn for as long as the turn works — through
// streaming, tool calls and the gaps between them — and times the WHOLE turn,
// so the figure only ever grows. It follows the SAME busy signal as the
// composer's arc border and Stop button, and names what the turn is doing: a
// named wait, the running tool ("Running", "Editing"), else thinking. The one
// pause it leaves out is a question the user is answering: that wait is theirs.
//
// Subscribes to what it needs ITSELF (rather than taking props) so per-token
// updates re-render only this leaf, not the whole AssistantMessage subtree.
export const TurnActivityIndicator: FC<{ thinking?: boolean }> = ({ thinking = false }) => {
  // Same rule the reasoning disclosure renders by (message-parts.tsx).
  const showReasoning = useStore($showReasoning)

  const { awaitingInput, busy, compacting, drafting, providerWait, turnStartedAt, turnTokens } =
    useThreadSessionStatus()

  const statusHint = useStatusHint(compacting, drafting, providerWait)
  const runningTool = useAuiState(s => runningToolName(s.message.content))
  const hint = statusHint || (runningTool ? toolPresentVerb(runningTool) : '')

  // Streaming can lead busy by one view flush on the first turn of a fresh
  // chat. Honor that lead only while this session still has an armed turn
  // clock: a pending bubble can outlive the backend's busy=false settle and
  // must not keep its tail timer running after the turn ends.
  const messageRunning = useAuiState(s => s.message.status?.type === 'running')
  const working = busy || (messageRunning && turnStartedAt !== undefined)
  const active = working && !awaitingInput

  // Renderer-synthesized load bar (see ResponseLoadingIndicator).
  const localLoad = useLocalModelLoad(active && !hint)
  const elapsed = useElapsedSeconds(active, undefined, turnStartedAt)

  // Once the row has been shown, keep its live region mounted across
  // working/idle flips: remounting a role="status" node makes screen readers
  // re-announce it (#46225). While idle it is visually hidden (sr-only, not
  // display:none, so it stays in the accessibility tree) and empty and
  // unlabelled — the pulse and timer only mount while active.
  const [everActive, setEverActive] = useState(false)

  if (active && !everActive) {
    setEverActive(true)
  }

  // A reply that has only thought so far, with the thinking not drawn, has
  // still put nothing on screen: it keeps the pre-first-token row.
  if (thinking && !showReasoning) {
    return <ResponseLoadingIndicator />
  }

  if (!active && !everActive) {
    return null
  }

  return <TurnActivityRow active={active} elapsed={elapsed} hint={hint} localLoad={localLoad} tokens={turnTokens} />
}
