import type { ComponentProps, FC, ReactNode } from 'react'

import { useSessionView } from '@/app/chat/session-view'
import { useI18n } from '@/i18n'
import { codeSpanPath, openPathInPreview, sessionPathBases } from '@/lib/path-links'

function plainText(node: ReactNode): null | string {
  if (typeof node === 'string') {
    return node
  }

  if (Array.isArray(node)) {
    const parts = node.map(plainText)

    return parts.every(part => part !== null) ? parts.join('') : null
  }

  return null
}

/**
 * Inline code in an answer. A span that names a file (`dispatch/labels.py`,
 * `src/app.ts:42`) is a link that opens the file in the side panel, the way
 * Claude Code's answers link the files they mention; everything else stays
 * plain code. A relative path resolves against this surface's cwd at click
 * time, and a path that is not there notifies instead of opening a dead tab.
 */
export const PathCode: FC<ComponentProps<'code'>> = ({ children, className, ...props }) => {
  const { t } = useI18n()
  const { $cwd, $messages } = useSessionView()
  const text = plainText(children)
  const path = text === null ? null : codeSpanPath(text)

  const code = (
    <code className={className} dir="ltr" {...props}>
      {children}
    </code>
  )

  if (!path) {
    return code
  }

  return (
    <button
      className="ref"
      data-path-link=""
      onClick={() => void openPathInPreview(path, sessionPathBases($cwd.get(), $messages.get()), t.preview.unavailable)}
      type="button"
    >
      {code}
    </button>
  )
}
