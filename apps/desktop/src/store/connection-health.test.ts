import { beforeEach, describe, expect, it, vi } from 'vitest'

import { $connectionHealth, CONNECTION_HEALTH_TTL_MS, probeConnectionHealth } from './connection-health'

const flush = () => new Promise(resolve => setTimeout(resolve, 0))

describe('probeConnectionHealth', () => {
  beforeEach(() => $connectionHealth.set({}))

  it('marks a reachable machine online and an unreachable or failing one offline', async () => {
    const test = vi.fn(async (id: string) => {
      if (id === 'broken') {
        throw new Error('ssh refused')
      }

      return { ok: id === 'up' }
    })

    probeConnectionHealth(['up', 'down', 'broken'], test)
    expect($connectionHealth.get().up?.state).toBe('checking')

    await flush()

    expect($connectionHealth.get().up?.state).toBe('online')
    expect($connectionHealth.get().down?.state).toBe('offline')
    expect($connectionHealth.get().broken?.state).toBe('offline')
  })

  it('asks a machine again only once its answer is stale', async () => {
    const test = vi.fn(async () => ({ ok: true }))

    probeConnectionHealth(['box'], test, 1_000)
    await flush()
    const answeredAt = $connectionHealth.get().box!.at

    probeConnectionHealth(['box'], test, answeredAt + 1_000)
    expect(test).toHaveBeenCalledTimes(1)

    probeConnectionHealth(['box'], test, answeredAt + CONNECTION_HEALTH_TTL_MS + 1)
    expect(test).toHaveBeenCalledTimes(2)
  })
})
