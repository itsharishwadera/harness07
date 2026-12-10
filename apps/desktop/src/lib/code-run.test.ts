import { describe, expect, it } from 'vitest'

import { parseRunOutput, runnableShellCommand } from './code-run'

describe('runnableShellCommand', () => {
  it('takes a one-line shell fence, without a copied prompt', () => {
    expect(runnableShellCommand('powershell', 'Get-Date\n')).toBe('Get-Date')
    expect(runnableShellCommand('bash', '$ ls -la')).toBe('ls -la')
    expect(runnableShellCommand('PowerShell', 'PS C:\\work> git status')).toBe('git status')
  })

  it('leaves other languages and multi-line scripts to Copy', () => {
    expect(runnableShellCommand('python', 'print(1)')).toBeNull()
    expect(runnableShellCommand(undefined, 'ls')).toBeNull()
    expect(runnableShellCommand('bash', 'cd app\nnpm test')).toBeNull()
    expect(runnableShellCommand('bash', '   ')).toBeNull()
  })
})

describe('parseRunOutput', () => {
  // What Windows PowerShell 5.1 printed for Run on `Get-Date` (colour codes and all).
  const PROMPT = 'PS C:\\Users\\ATM\\Documents\\harness07-main> '

  it('keeps only what the command printed, and sees the prompt come back', () => {
    const raw = `\u001b[?25l${PROMPT}\u001b[93mGet-Date\u001b[0m\r\n\r\n10 December 2026 07:55:53\r\n\r\n\r\n${PROMPT}`

    expect(parseRunOutput(raw, 'Get-Date')).toEqual({ finished: true, text: '10 December 2026 07:55:53' })
  })

  it('is still running until the prompt is back', () => {
    const raw = `${PROMPT}npm test\r\n> app@1.0.0 test\r\nrunning 3 suites`

    expect(parseRunOutput(raw, 'npm test')).toEqual({ finished: false, text: '> app@1.0.0 test\nrunning 3 suites' })
  })

  it('reads a POSIX prompt and nothing before the echo', () => {
    expect(parseRunOutput('user@box:~/app$ ', 'ls')).toEqual({ finished: false, text: '' })
    expect(parseRunOutput('user@box:~/app$ ls\r\nREADME.md  src\r\nuser@box:~/app$ ', 'ls')).toEqual({
      finished: true,
      text: 'README.md  src'
    })
  })
})
