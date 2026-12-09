import { afterEach, describe, expect, it } from 'vitest'

import {
  $commandPaletteOpen,
  $commandPaletteType,
  closeCommandPalette,
  openCommandPalette,
  toggleCommandPalette
} from '@/store/command-palette'

import { stepPaletteType } from './palette-chrome'

afterEach(() => closeCommandPalette())

describe('palette type', () => {
  it('steps through the types with ←/→, wrapping at both ends', () => {
    expect(stepPaletteType('all', -1)).toBe('commands')
    expect(stepPaletteType('commands', 1)).toBe('all')
    expect(stepPaletteType('all', 1)).toBe('sessions')
  })

  it('reopens on All after a surface opened it on one type', () => {
    openCommandPalette('sessions')
    closeCommandPalette()
    toggleCommandPalette()

    expect($commandPaletteOpen.get()).toBe(true)
    expect($commandPaletteType.get()).toBe('all')
  })
})
