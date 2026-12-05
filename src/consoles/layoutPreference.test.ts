import { beforeEach, describe, expect, it } from 'vitest'
import { loadLayoutChoice, saveLayoutChoice } from './layoutPreference'

const KEY = 'libero:board-layout:volleyball'

const brokenStorage = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
} as unknown as Storage

describe('board layout preference', () => {
  beforeEach(() => localStorage.clear())

  it('round-trips the layout chosen for a sport', () => {
    saveLayoutChoice('volleyball', 'minimal')
    expect(localStorage.getItem(KEY)).toBe('minimal')
    expect(loadLayoutChoice('volleyball')).toBe('minimal')
  })

  it('keeps each sport apart', () => {
    saveLayoutChoice('volleyball', 'minimal')
    expect(loadLayoutChoice('football')).toBeNull()
  })

  it('returns null when nothing has been chosen', () => {
    expect(loadLayoutChoice('volleyball')).toBeNull()
  })

  it('works without storage (blocked or missing)', () => {
    expect(loadLayoutChoice('volleyball', brokenStorage)).toBeNull()
    expect(() =>
      saveLayoutChoice('volleyball', 'minimal', brokenStorage),
    ).not.toThrow()
  })
})
