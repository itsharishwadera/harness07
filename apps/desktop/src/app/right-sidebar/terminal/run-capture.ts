import { recordCodeRunOutput, settleCodeRun } from '@/store/code-runs'

// A command that never hands the prompt back (a server, a watcher) stops being
// followed after this; the card keeps what it printed.
const RUN_CAPTURE_LIMIT_MS = 10 * 60_000

/** Follow what the terminal prints after a code block's Run sends `command`,
 *  until the shell shows its prompt again. */
export function captureRunOutput(sessionId: string, command: string): void {
  const terminal = window.hermesDesktop?.terminal

  if (!terminal) {
    settleCodeRun(command)

    return
  }

  let raw = ''
  const stops: (() => void)[] = []

  const stop = () => {
    stops.splice(0).forEach(dispose => dispose())
    settleCodeRun(command)
  }

  stops.push(
    terminal.onData(sessionId, (payload, options) => {
      if (options?.replay) {
        return
      }

      raw += payload

      if (recordCodeRunOutput(command, raw)) {
        stop()
      }
    })
  )
  stops.push(terminal.onExit(sessionId, stop))

  const timer = window.setTimeout(stop, RUN_CAPTURE_LIMIT_MS)

  stops.push(() => window.clearTimeout(timer))
}
