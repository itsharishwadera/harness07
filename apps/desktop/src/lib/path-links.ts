// File paths the transcript can open in the side panel: the detector that
// decides whether an inline code span names a file, the folders a mentioned
// relative path may be relative to, and the opener every transcript surface
// (output tiles, edit rows, path links) shares.

import { isDesktopFsRemoteMode, readDesktopDir } from '@/lib/desktop-fs'
import { normalizeOrLocalPreviewTarget } from '@/lib/local-preview'
import { notifyError } from '@/store/notifications'
import { openPreview, type PreviewTarget } from '@/store/preview'

// Extensions a code span must end in to read as a file. An allowlist, not
// "anything dotted": `os.path`, `example.com`, `v1.0.1` and `np.array` are
// code, not files.
const FILE_EXTENSIONS = new Set([
  'bat', 'c', 'cc', 'cfg', 'cjs', 'cpp', 'cs', 'css', 'csv', 'dart', 'env', 'go', 'gradle', 'h', 'hpp', 'htm',
  'html', 'ini', 'ipynb', 'java', 'jpeg', 'jpg', 'js', 'json', 'jsonl', 'jsx', 'kt', 'less', 'lock', 'log', 'lua',
  'md', 'mdx', 'mjs', 'pdf', 'php', 'png', 'ps1', 'py', 'r', 'rb', 'rs', 'scss', 'sh', 'sql', 'svelte', 'svg',
  'swift', 'toml', 'ts', 'tsv', 'tsx', 'txt', 'vue', 'webp', 'xml', 'yaml', 'yml', 'zig'
])

// A path, optionally followed by `:line` or `:line:col` the way compilers and
// agents cite a location. No spaces, no URL scheme.
const PATH_RE = /^(?<path>(?:~|\.{1,2})?[\\/]?(?:[\w@.+-]+[\\/])*[\w@+-][\w@.+-]*\.(?<ext>[A-Za-z0-9]+))(?::\d+(?::\d+)?)?$/
const WINDOWS_PATH_RE = /^(?<path>[A-Za-z]:[\\/](?:[\w@ .+-]+[\\/])*[\w@+-][\w@.+-]*\.(?<ext>[A-Za-z0-9]+))(?::\d+(?::\d+)?)?$/
const ABSOLUTE_RE = /^(?:[A-Za-z]:[\\/]|[\\/]|~[\\/])/

// Tool arguments that name a file the tool touched, or the folder it ran in.
const FILE_ARG_KEYS = ['path', 'file', 'filepath', 'file_path']
const DIR_ARG_KEYS = ['workdir', 'cwd']

// Folders tried for one mentioned relative path, cwd included: enough for a
// session that worked in a few project folders, few enough to probe on click.
const MAX_BASES = 8

/**
 * The file path an inline code span names, without a trailing `:line`, or
 * null when the span is code rather than a path.
 */
export function codeSpanPath(text: string): null | string {
  const raw = text.trim()

  if (!raw || raw.length > 260 || raw.includes('://')) {
    return null
  }

  const match = WINDOWS_PATH_RE.exec(raw) ?? PATH_RE.exec(raw)
  const ext = match?.groups?.ext?.toLowerCase()

  return match?.groups?.path && ext && FILE_EXTENSIONS.has(ext) ? match.groups.path : null
}

const isAbsolutePath = (path: string) => ABSOLUTE_RE.test(path)

const separatorOf = (path: string) => (path.includes('\\') && !path.includes('/') ? '\\' : '/')

const trimSeparators = (path: string) => path.replace(/[\\/]+$/, '')

function parentDir(path: string): null | string {
  const trimmed = trimSeparators(path)
  const cut = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))

  // Stop above a drive or the filesystem root: a mention is never relative to `C:\`.
  if (cut <= 0 || /^[A-Za-z]:$/.test(trimmed.slice(0, cut))) {
    return null
  }

  return trimmed.slice(0, cut)
}

function joinPath(base: string, relative: string): string {
  const sep = separatorOf(base)

  return `${trimSeparators(base)}${sep}${relative.replace(/^\.[\\/]/, '').replace(/[\\/]/g, sep)}`
}

const sameDir = (a: string, b: string) =>
  trimSeparators(a).replace(/\\/g, '/').toLowerCase() === trimSeparators(b).replace(/\\/g, '/').toLowerCase()

function argsRecord(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return {}
    }
  }

  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

/**
 * The folders a relative path mentioned in this session may be relative to:
 * the session's cwd first (Claude Code's paths are cwd-relative), then each
 * folder the session's tools worked in, nearest first, walking up from a
 * touched file to its project root. An agent that built `~/shop/app.py` from a
 * home-folder session mentions `app.py` meaning `~/shop/app.py`.
 */
export function pathBases(cwd: null | string | undefined, parts: readonly unknown[]): string[] {
  const bases: string[] = []

  const add = (dir: null | string) => {
    if (dir && isAbsolutePath(dir) && !bases.some(base => sameDir(base, dir))) {
      bases.push(trimSeparators(dir))
    }
  }

  add(cwd?.trim() || null)

  for (const raw of [...parts].reverse()) {
    const part = (raw ?? {}) as { args?: unknown; type?: unknown }

    if (part.type !== 'tool-call') {
      continue
    }

    const args = argsRecord(part.args)

    for (const key of DIR_ARG_KEYS) {
      add(typeof args[key] === 'string' ? (args[key] as string) : null)
    }

    for (const key of FILE_ARG_KEYS) {
      const file = args[key]

      if (typeof file !== 'string' || !isAbsolutePath(file)) {
        continue
      }

      for (let dir = parentDir(file); dir && !(cwd && sameDir(dir, cwd)); dir = parentDir(dir)) {
        add(dir)
      }
    }
  }

  return bases.slice(0, MAX_BASES)
}

/** `pathBases` over a whole session's messages. */
export const sessionPathBases = (
  cwd: null | string | undefined,
  messages: readonly { parts: readonly unknown[] }[]
): string[] => pathBases(cwd, messages.flatMap(message => message.parts))

async function existsRemotely(path: string): Promise<boolean> {
  const dir = parentDir(path)

  if (!dir) {
    return false
  }

  try {
    const listing = await readDesktopDir(dir)
    const name = trimSeparators(path).slice(dir.length + 1)
    // Windows file names match whatever case the answer wrote them in.
    const fold = /^[A-Za-z]:/.test(path) ? (value: string) => value.toLowerCase() : (value: string) => value

    return listing.entries.some(entry => !entry.isDirectory && fold(entry.name) === fold(name))
  } catch {
    return false
  }
}

/**
 * The preview target for the first candidate that exists. Locally the main
 * process's resolution is authoritative (it answers null for a missing file);
 * a remote backend's resolution is not, so its folder listing decides.
 */
async function existingTarget(path: string, bases: readonly string[]): Promise<null | PreviewTarget> {
  const candidates = isAbsolutePath(path) || bases.length === 0 ? [path] : bases.map(base => joinPath(base, path))
  const remote = isDesktopFsRemoteMode()

  for (const candidate of candidates) {
    if (remote && !(await existsRemotely(candidate))) {
      continue
    }

    const target = await normalizeOrLocalPreviewTarget(candidate, bases[0])

    if (target) {
      return target
    }
  }

  return null
}

/**
 * Open a file in the preview pane. A relative path is tried against `bases`
 * (see `pathBases`; a bare cwd string works too). A path that is not there
 * (deleted, or never existed) notifies `failure` instead of opening a dead tab.
 */
export async function openPathInPreview(
  path: string,
  bases: null | readonly string[] | string | undefined,
  failure: string,
  shape: (target: PreviewTarget) => PreviewTarget = target => target
): Promise<void> {
  const baseList = typeof bases === 'string' ? (bases ? [bases] : []) : (bases ?? [])

  try {
    const target = await existingTarget(path, baseList)

    if (!target) {
      throw new Error(`Could not find ${path}`)
    }

    openPreview(shape(target))
  } catch (error) {
    notifyError(error, failure)
  }
}
