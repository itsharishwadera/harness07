import { $gateway } from '@/store/gateway'
import { $activeSessionId, setPlanModeActive } from '@/store/session'
import { requestForOwnedSession } from '@/store/session-states'

import type { GatewayRequester } from './yolo-session'

/**
 * Claude Code's Plan mode for one session: only read-only tools run until it is switched off
 * (the backend's `config.set key=plan`, tools/approval_plan.py). Per session, like `/yolo`, so the
 * profile's approval mode, the CLI and cron are untouched. Routed to the session's owner.
 */
export async function setSessionPlan(
  requestGateway: GatewayRequester,
  sessionId: string,
  enabled: boolean
): Promise<boolean> {
  const result = await requestForOwnedSession<{ value?: string }>(sessionId, requestGateway, 'config.set', {
    key: 'plan',
    session_id: sessionId,
    value: enabled ? '1' : '0'
  })

  const active = result?.value === '1'

  setPlanModeActive(active)

  return active
}

/** Set Plan mode from the composer chip. With no session yet it is armed locally and applied when the
 *  draft's session is created, as an armed YOLO is. */
export async function setPlanModeEnabled(enabled: boolean): Promise<boolean> {
  const sessionId = $activeSessionId.get()

  if (!sessionId) {
    setPlanModeActive(enabled)

    return enabled
  }

  const gateway = $gateway.get()

  if (!gateway) {
    throw new Error('harness07 gateway unavailable')
  }

  return setSessionPlan((method, params) => gateway.request(method, params), sessionId, enabled)
}
