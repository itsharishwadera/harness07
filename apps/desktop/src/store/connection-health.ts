import { map } from 'nanostores'

import type { DesktopConnectionTestResult } from '@/global'

export type ConnectionHealth = 'checking' | 'offline' | 'online'

interface HealthEntry {
  at: number
  state: ConnectionHealth
}

/** How long a probe answer stands before the menu asks again. */
export const CONNECTION_HEALTH_TTL_MS = 60_000

/** Last known reachability per saved machine, for the environment menu's dots. */
export const $connectionHealth = map<Record<string, HealthEntry>>({})

type TestConnection = (id: string) => Promise<DesktopConnectionTestResult>

export function healthFromTest(result: DesktopConnectionTestResult): ConnectionHealth {
  return result.ok === true || result.reachable === true ? 'online' : 'offline'
}

/**
 * Probes the machines whose answer is missing or stale, all at once; one in
 * flight per machine. Opening the menu calls this, so a dot is at most a
 * minute old and nothing polls in the background.
 */
export function probeConnectionHealth(ids: readonly string[], test: TestConnection, now = Date.now()): void {
  const current = $connectionHealth.get()

  for (const id of ids) {
    const entry = current[id]

    if (entry && (entry.state === 'checking' || now - entry.at < CONNECTION_HEALTH_TTL_MS)) {
      continue
    }

    $connectionHealth.setKey(id, { at: now, state: 'checking' })

    void test(id)
      .then(result => healthFromTest(result))
      .catch((): ConnectionHealth => 'offline')
      .then(state => $connectionHealth.setKey(id, { at: Date.now(), state }))
  }
}
