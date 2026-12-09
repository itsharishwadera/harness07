import { getSessionMessages, listAllProfileSessions } from '@/hermes'
import { downloadGatewayMediaFile, isArtifactFilePath, isRemoteGateway } from '@/lib/media'

import { type ArtifactLoadResult, type ArtifactRecord, loadArtifactsForSessions } from './artifact-utils'

/** How many recent sessions the artifact index reads. */
const RECENT_SESSION_COUNT = 30

/** Artifacts from the recent sessions' transcripts, newest first: the Artifacts
 *  page and the palette's Artifacts type list the same set. */
export async function fetchRecentArtifacts(): Promise<ArtifactLoadResult & { sessionCount: number }> {
  const sessions = (await listAllProfileSessions(RECENT_SESSION_COUNT, 1)).sessions

  const { artifacts, failures } = await loadArtifactsForSessions(sessions, (session, page) =>
    getSessionMessages(session.id, session.profile, { ...page, includeCompacted: true, order: 'oldest' })
  )

  return { artifacts: artifacts.sort((left, right) => right.timestamp - left.timestamp), failures, sessionCount: sessions.length }
}

/** Open an artifact where it lives. Throws when it cannot be opened. */
export async function openArtifactRecord(artifact: ArtifactRecord): Promise<void> {
  const { href } = artifact

  // A gateway-local file resolves to file:// in remote mode (the file
  // lives on the gateway, not this disk). Opening that locally fails —
  // and an OAuth remote connection has no query token to build a download
  // URL. Fetch the bytes over the authenticated fs bridge instead.
  // Tilde/relative hrefs have no file URL form. Keep them gateway-owned:
  // expanding them on the client would target the wrong home or cwd.
  if (isRemoteGateway() && isArtifactFilePath(artifact.value)) {
    await downloadGatewayMediaFile(artifact.value, { sessionId: artifact.sessionId, profile: artifact.profile })

    return
  }

  if (window.hermesDesktop?.openExternal) {
    await window.hermesDesktop.openExternal(href)
  } else {
    window.open(href, '_blank', 'noopener,noreferrer')
  }
}
