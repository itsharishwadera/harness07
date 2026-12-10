import { atom, computed, type ReadableAtom } from 'nanostores'

import { runInTerminal } from '@/app/right-sidebar/store'
import { parseRunOutput } from '@/lib/code-run'

/**
 * The last Run of each code-block command (Claude Code's card under the block),
 * keyed by the command itself so every block showing it shows its last result.
 * Lives for the window session; never written into the transcript.
 */
export interface CodeRun {
  output: string
  status: 'done' | 'running'
}

export const $codeRuns = atom<Record<string, CodeRun>>({})

const patch = (command: string, run: CodeRun) => $codeRuns.set({ ...$codeRuns.get(), [command]: run })

/** Run the command in the terminal pane and collect its output for the card. */
export function startCodeRun(command: string): void {
  patch(command, { output: '', status: 'running' })
  runInTerminal(command, { capture: true })
}

/** Raw terminal output since the command was sent; returns true once the prompt is back. */
export function recordCodeRunOutput(command: string, raw: string): boolean {
  const { finished, text } = parseRunOutput(raw, command)

  patch(command, { output: text, status: finished ? 'done' : 'running' })

  return finished
}

/** Stop waiting (the terminal went away or the run took too long): keep what it printed. */
export function settleCodeRun(command: string): void {
  const run = $codeRuns.get()[command]

  if (run?.status === 'running') {
    patch(command, { ...run, status: 'done' })
  }
}

export const codeRun = (command: string): ReadableAtom<CodeRun | undefined> =>
  computed($codeRuns, runs => runs[command])
