import { describe, expect, it } from 'vitest'

import { buildToolView, type ToolPart } from './fallback-model'
import { failedToolCount, summarizeToolRun } from './run-summary'

// Real calls from a harness07 build session, where these rows read
// "Ran code from hermes_tools import patch + 7 commands  822 stdout_bytes",
// "Ran sleep 6 + 12 commands" and "Tool Call".
const call = (toolName: string, args: unknown, result: unknown = { status: 'success' }): ToolPart => ({
  args: args as ToolPart['args'],
  result,
  toolCallId: `${toolName}-1`,
  toolName,
  type: 'tool-call'
})

const title = (part: ToolPart) => buildToolView(part, '').title

describe('a step reads as one plain sentence', () => {
  it('names one short command, and only that', () => {
    expect(title(call('terminal', { command: 'cd /app && npm test 2>&1 | tail -20' }))).toBe('Ran npm test')
  })

  it('says "Ran a command" for chains, waits and long lines instead of printing them', () => {
    for (const command of [
      'sleep 6; curl -s http://localhost:8081/login; tail -5 log.txt',
      'J=$TMPDIR/cj2.txt; curl -c $J http://x; grep a $J',
      `python -c "${'x'.repeat(80)}"`
    ]) {
      expect(title(call('terminal', { command }))).toBe('Ran a command')
    }
  })

  it('never splits Python into shell commands, and shows no byte tallies', () => {
    const view = buildToolView(
      call(
        'execute_code',
        { code: 'from hermes_tools import patch\nprint(patch("app.py", "a", "b"))\nprint(1); print(2)' },
        { exit_code: 0, output: 'True\n', status: 'success', stdout_bytes_captured: 822, stdout_bytes_total: 822 }
      ),
      ''
    )

    expect(view.title).toBe('Ran code')
    expect(view.countLabel).toBeUndefined()
  })

  it('names a bridged process call by what it did', () => {
    const killed = call('tool_call', {
      calls: [{ arguments: { action: 'kill', session_id: 'proc_fdd3fb3efdd9' }, name: 'process_manage' }]
    })

    expect(title(killed)).toBe('Stopped a background process')
  })

  it('titles a live bridged row by its real tool, not its display label', () => {
    const live = {
      ...call('Process Manage  kill proc_fdd3fb3efdd', { action: 'kill', session_id: 'proc_fdd3fb3efdd9' }),
      innerToolName: 'process_manage'
    }

    expect(title(live)).toBe('Stopped a background process')
    expect(summarizeToolRun([live, call('terminal', { command: 'ls' })], false)).not.toContain('Process Manage')
  })

  it('never shows a result that leaked into the command preview', () => {
    expect(title(call('terminal', { context: '{"output": "", "exit_code": 0, "error": null}' }))).toBe('Ran a command')
  })

  it('reads an edit as "Edited <file>"', () => {
    expect(title(call('patch', { new_string: 'b', old_string: 'a', path: 'C:/app/launcher.py' }))).toBe(
      'Edited launcher.py'
    )
  })
})

describe('a run of steps', () => {
  it('says "Ran a command", never "Ran 1 command" or the command line', () => {
    expect(summarizeToolRun([call('terminal', { command: 'sleep 4; curl -s x; echo ok' })], false)).toBe('Ran a command')
    expect(summarizeToolRun([call('execute_code', { code: 'from x import y\nprint(y)' })], true)).toBe('Running a command')
  })

  it('keeps failures out of the sentence; they are counted for the red tag', () => {
    const tools = [
      call('terminal', { command: 'pytest' }, { exit_code: 1, output: 'FAILED', status: 'error' }),
      call('read_file', { path: 'a.py' })
    ]

    tools[0]!.isError = true

    expect(summarizeToolRun(tools, false)).not.toMatch(/failed/i)
    expect(failedToolCount(tools)).toBe(1)
  })
})
