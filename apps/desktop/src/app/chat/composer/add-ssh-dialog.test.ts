import { describe, expect, it } from 'vitest'

import { sshDefaultLabel, sshHostWithPort } from './add-ssh-dialog'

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
