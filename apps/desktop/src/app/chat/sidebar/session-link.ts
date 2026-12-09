import { sessionRoute } from '@/app/routes'

/** Where the copied link opens: the native app through its deep-link handler, or this Webapp. */
export type SessionLinkHost = { kind: 'native' } | { kind: 'browser'; origin: string; pathname: string }

/**
 * The link "Copy link" puts on the clipboard. Native Desktop hands out
 * `hermes://open/<id>`, which the OS routes back to the app and the deep-link
 * handler turns into the session's route. The Webapp hands out its own address
 * with the session's hash route, so the link opens in any tab already signed in.
 */
export function sessionLink(sessionId: string, host: SessionLinkHost): string {
  if (host.kind === 'native') {
    return `hermes://open/${encodeURIComponent(sessionId)}`
  }

  return `${host.origin}${host.pathname}#${sessionRoute(sessionId)}`
}
