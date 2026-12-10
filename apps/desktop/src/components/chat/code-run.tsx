import { useStore } from '@nanostores/react'
import { type FC, useMemo } from 'react'

import { setTerminalTakeover } from '@/app/right-sidebar/store'
import { Codicon } from '@/components/ui/codicon'
import { useI18n } from '@/i18n'
import { codeRun, startCodeRun } from '@/store/code-runs'

const CORNER_BUTTON =
  'grid size-7 place-items-center rounded-[0.5rem] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'

/** ▷ on a one-line shell block: runs it straight away in the terminal pane, as Claude Code does. */
export const RunCodeButton: FC<{ command: string }> = ({ command }) => {
  const { t } = useI18n()

  return (
    <button
      aria-label={t.assistant.tool.runInTerminal}
      className={CORNER_BUTTON}
      data-slot="code-run"
      onClick={() => startCodeRun(command)}
      type="button"
    >
      <Codicon className="text-[0.875rem]" name="play" />
    </button>
  )
}

/** The card under a block that was run: what the command printed, and a way back to the terminal. */
export const CodeRunOutput: FC<{ command: string }> = ({ command }) => {
  const { t } = useI18n()
  const run = useStore(useMemo(() => codeRun(command), [command]))

  if (!run) {
    return null
  }

  const running = run.status === 'running'

  return (
    <div
      aria-busy={running || undefined}
      className="relative w-0 min-w-full rounded-[0.5rem] border border-(--ui-stroke-tertiary) bg-(--ui-bg-elevated)"
      data-slot="code-run-output"
    >
      <pre className="m-0 max-h-60 overflow-auto whitespace-pre-wrap break-words py-3 pl-3 pr-10 font-mono text-[length:calc(0.8125rem*var(--conversation-text-scale,1))] leading-[calc(1.1875rem*var(--conversation-text-scale,1))] text-muted-foreground">
        {run.output || (running ? t.assistant.tool.runRunning : t.assistant.tool.runNoOutput)}
      </pre>
      <button
        aria-label={t.assistant.tool.showTerminal}
        className={`absolute right-[0.4375rem] top-[0.4375rem] ${CORNER_BUTTON}`}
        data-slot="code-run-terminal"
        onClick={() => setTerminalTakeover(true)}
        type="button"
      >
        <Codicon className="text-[0.875rem]" name="terminal" />
      </button>
    </div>
  )
}
