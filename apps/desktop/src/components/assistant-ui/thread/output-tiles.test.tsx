// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { deriveOutputFiles } from './output-files'
import { outputSizeLabel, OutputTiles } from './output-tiles'

afterEach(cleanup)

const write = (path: string, content: string, ok = true) => ({
  args: { content, path },
  result: ok ? { bytes_written: content.length, success: true } : { error: 'denied', success: false },
  toolCallId: `w-${path}`,
  toolName: 'write_file',
  type: 'tool-call'
})

describe('the files a turn produced', () => {
  it('become one tile each with a type badge, name and size; source edits and failures do not', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>'

    const files = deriveOutputFiles([
      write('/work/out/label.svg', svg),
      write('/work/app.py', 'print(1)'),
      write('/work/out/report.pdf', 'x', false),
      write('C:\\work\\out\\index.html', '<p>hi</p>')
    ])

    expect(files.map(file => [file.badge, file.name, file.size])).toEqual([
      ['SVG', 'label.svg', svg.length],
      ['HTML', 'index.html', 9]
    ])
  })

  it('reads a bridged row by its real tool: reading an image is not making one', () => {
    const read = { ...write('/work/photo.png', ''), args: { path: '/work/photo.png' }, innerToolName: 'read_file' }

    expect(deriveOutputFiles([{ ...read, toolName: 'Read photo.png' }])).toEqual([])
  })

  it('leaves out a server template: it is source the app renders, not a page to open', () => {
    const files = deriveOutputFiles([
      write('/work/templates/base.html', '<!doctype html><body>{% block content %}{% endblock %}</body>'),
      write('/work/templates/login.html', '{% extends "base.html" %}'),
      write('/work/scanner_test.html', '<!doctype html><p>Scan here</p>')
    ])

    expect(files.map(file => file.name)).toEqual(['scanner_test.html'])
  })

  it('counts a rewrite of the same file once, at its latest size', () => {
    const files = deriveOutputFiles([write('/work/chart.png', 'a'), write('C:/work/x.png', 'b'), write('/work/chart.png', 'abc')])

    expect(files.map(file => [file.name, file.size])).toEqual([
      ['chart.png', 3],
      ['x.png', 1]
    ])
  })

  it('renders as tiles under the reply, not as raw paths', () => {
    const { container } = render(<OutputTiles parts={[write('/work/out/label.svg', '<svg/>')]} />)

    const tile = container.querySelector('[data-slot="aui_output-tiles"] button')
    expect(tile?.textContent).toContain('label.svg')
    expect(tile?.textContent).toContain('SVG · 6 B')
    expect(container.textContent).not.toContain('/work/out')
  })

  it('sizes like Claude Code: decimal kilobytes', () => {
    expect(outputSizeLabel(3700)).toBe('3.7 kB')
    expect(outputSizeLabel(2_500_000)).toBe('2.5 MB')
  })
})
