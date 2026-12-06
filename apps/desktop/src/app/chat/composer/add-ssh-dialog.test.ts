import { describe, expect, it } from 'vitest'

import { sshDefaultLabel, sshErrorText, sshHostWithPort, testOkText } from './add-ssh-dialog'

describe('sshHostWithPort', () => {
  it('keeps the host as typed when no port is given', () => {
    expect(sshHostWithPort(' me@box ', '')).toBe('me@box')
  })

  it('appends the port, replacing one already typed into the host', () => {
    expect(sshHostWithPort('me@box', '2222')).toBe('me@box:2222')
    expect(sshHostWithPort('me@box:22', '2200')).toBe('me@box:2200')
  })
})

describe('sshDefaultLabel', () => {
  it('names the connection after the host, without user or port', () => {
    expect(sshDefaultLabel('me@build-box:2222')).toBe('build-box')
    expect(sshDefaultLabel('workstation')).toBe('workstation')
  })
})

describe('connection test text', () => {
  const errors = {
    'auth-failed': 'auth',
    'hermes-not-found': 'missing',
    'host-key-changed': 'key',
    'interactive-auth': 'interactive',
    timeout: 'timeout',
    unknown: 'unknown',
    unreachable: 'unreachable',
    'unsupported-platform': 'platform',
    'update-required': 'update'
  }

  it('names the failure from the SSH error code, else the raw error, else a generic line', () => {
    expect(sshErrorText({ sshError: 'auth-failed' }, errors)).toBe('auth')
    expect(sshErrorText({ error: 'boom' }, errors)).toBe('boom')
    expect(sshErrorText({}, errors)).toBe('unknown')
  })

  it('reports the version and platform the test found', () => {
    expect(testOkText({ ok: true, remoteHermesVersion: '1.2', remotePlatform: 'linux' }, d => `ok ${d}`)).toBe(
      'ok 1.2 · linux'
    )
  })
})
