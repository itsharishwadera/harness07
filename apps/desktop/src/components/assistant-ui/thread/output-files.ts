// Pure derivation for the tiles under a reply: the files a turn produced that a
// reader opens rather than edits (a page, an image, a PDF, a sheet). Source the
// turn edited belongs to the changed-files card, never here. No React/DOM.

import { parseMaybeObject, toolPreviewOutcome } from '@/components/assistant-ui/tool/fallback-model'
import { looksLikePath } from '@/components/assistant-ui/tool/fallback-model/targets'
import type { ToolPart } from '@/components/assistant-ui/tool/fallback-model/types'
import { isFileEditTool } from '@/lib/tool-render-class'

export type OutputKind = 'document' | 'image' | 'page'

export interface OutputFile {
  /** Upper-case extension for the tile's type badge ("SVG", "PDF"). */
  badge: string
  kind: OutputKind
  /** Basename, for the tile label. */
  name: string
  /** Path exactly as the tool reported it. */
  path: string
  /** Bytes the tool wrote, when its arguments carried the content. */
  size?: number
}

const KIND_BY_EXTENSION: Record<string, OutputKind> = {
  bmp: 'image',
  csv: 'document',
  docx: 'document',
  gif: 'image',
  htm: 'page',
  html: 'page',
  jpeg: 'image',
  jpg: 'image',
  pdf: 'document',
  png: 'image',
  pptx: 'document',
  svg: 'image',
  tsv: 'document',
  webp: 'image',
  xlsx: 'document'
}

// Jinja, Django, Liquid and Twig block tags: a template, not a finished page.
const TEMPLATE_TAG_RE = /\{%-?\s*[a-z]/i

const fileUrlPath = (value: string) =>
  /^file:\/\//i.test(value) ? decodeURIComponent(value.replace(/^file:\/\/(?:localhost)?/i, '')).replace(/^\/([A-Za-z]:)/, '$1') : value

const basename = (path: string) => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || path

/** One file however it was spelled (`C:\a`, `C:/a`, `file:///C:/a`). */
const pathKey = (path: string) => path.replace(/[\\/]+/g, '/').toLowerCase()

function writtenBytes(part: ToolPart): number | undefined {
  const args = parseMaybeObject(part.args)
  const content = args.content

  return typeof content === 'string' ? new TextEncoder().encode(content).length : undefined
}

/**
 * One tile per viewable file the turn's tools produced, first-produced order,
 * deduped across spellings. Only landed calls count: a running call has made
 * nothing yet and a failed one may have made nothing at all.
 */
export function deriveOutputFiles(parts: readonly unknown[]): OutputFile[] {
  const byKey = new Map<string, OutputFile>()

  for (const raw of parts) {
    const part = (raw ?? {}) as Partial<ToolPart>

    if (part.type !== 'tool-call' || typeof part.toolName !== 'string') {
      continue
    }

    const { previewTarget, status } = toolPreviewOutcome(part as ToolPart)

    if (status !== 'success' || !previewTarget || !looksLikePath(previewTarget)) {
      continue
    }

    const path = fileUrlPath(previewTarget)
    const name = basename(path)
    const extension = /\.([A-Za-z0-9]+)$/.exec(name)?.[1]?.toLowerCase() ?? ''
    const kind = KIND_BY_EXTENSION[extension]

    if (!kind) {
      continue
    }

    // A server template (`{% extends "base.html" %}`) is source the app renders,
    // not a page to open; an HTML edit whose content the call does not carry is
    // the changed-files card's.
    const content = parseMaybeObject(part.args).content

    const written = isFileEditTool(part.innerToolName || part.toolName)

    if (kind === 'page' && written && (typeof content !== 'string' || TEMPLATE_TAG_RE.test(content))) {
      continue
    }

    const size = writtenBytes(part as ToolPart)
    const existing = byKey.get(pathKey(path))

    if (existing) {
      // A rewrite of the same file: the tile shows what is on disk now.
      existing.size = size ?? existing.size
    } else {
      byKey.set(pathKey(path), { badge: extension.toUpperCase(), kind, name, path, ...(size === undefined ? {} : { size }) })
    }
  }

  return [...byKey.values()]
}
