import { describe, expect, it } from 'vitest'
import { registerBuiltinBoards } from './builtin'
import { BoardRegistry } from './registry'

describe('registerBuiltinBoards', () => {
  it('offers football its full layout', () => {
    const registry = new BoardRegistry()
    registerBuiltinBoards(registry)
    const entry = registry.layouts('football')!
    expect(entry.defaultId).toBe('full')
    expect(entry.layouts.map((l) => l.id)).toEqual(['full'])
  })

  it('offers volleyball a full and a minimal layout', () => {
    const registry = new BoardRegistry()
    registerBuiltinBoards(registry)
    const entry = registry.layouts('volleyball')!
    expect(entry.defaultId).toBe('full')
    expect(entry.layouts.map((l) => l.id)).toEqual(['full', 'minimal'])
    expect(entry.layouts.map((l) => l.label)).toEqual(['Full', 'Minimal'])
  })
})
