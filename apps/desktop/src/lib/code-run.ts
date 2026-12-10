/**
 * Run on a code block (Claude Code's ▷ beside Copy): which fences can run, and
 * how the terminal's raw output becomes the card under the block.
 */

const SHELL_LANGUAGES = new Set(['bash', 'bat', 'cmd', 'powershell', 'ps1', 'pwsh', 'sh', 'shell', 'zsh'])

// A copied prompt in front of the command (`$ ls`, `PS> ls`, `PS C:\x> ls`).
const LEADING_PROMPT = /^(?:PS(?: [^>]*)?>|\$)\s+/

/** The command a fence runs, or null: a shell language and exactly one non-empty line. */
export function runnableShellCommand(language: string | undefined, code: string): null | string {
  if (!SHELL_LANGUAGES.has((language ?? '').trim().toLowerCase())) {
    return null
  }

  const text = code.trim()

  if (!text || text.includes('\n')) {
    return null
  }

  return text.replace(LEADING_PROMPT, '').trim() || null
}

// CSI (colours, cursor moves), OSC (titles, cwd reports), then any lone escape.
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-_]/g

// A shell prompt waiting for input: PowerShell's `PS C:\dir>` or a POSIX `...$`, `#`, `%`, `>`.
const PROMPT_LINE = /^(?:PS [^\n]*>|\S[^\n]*[$#%>])\s*$/

const MAX_OUTPUT_CHARS = 20_000

export interface RunOutput {
  /** What the command printed: no echo of the command, no prompt, no colour codes. */
  text: string
  /** The shell printed its prompt again, so the command has finished. */
  finished: boolean
}

function visibleLines(raw: string): string[] {
  return raw
    .replace(ANSI, '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    // eslint-disable-next-line no-control-regex
    .map(line => line.slice(line.lastIndexOf('\r') + 1).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ''))
}

/** Read what the terminal showed since the command was sent. */
export function parseRunOutput(raw: string, command: string): RunOutput {
  const lines = visibleLines(raw)
  const echo = lines.findIndex(line => line.trimEnd().endsWith(command))

  if (echo === -1) {
    return { finished: false, text: '' }
  }

  const after = lines.slice(echo + 1)
  const last = after.length > 0 ? after[after.length - 1]!.trimEnd() : ''
  const finished = PROMPT_LINE.test(last)
  const body = (finished ? after.slice(0, -1) : after).join('\n').replace(/^\s*\n/, '').trimEnd()

  return { finished, text: body.length > MAX_OUTPUT_CHARS ? body.slice(-MAX_OUTPUT_CHARS) : body }
}
