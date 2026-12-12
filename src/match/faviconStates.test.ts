/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Read from disk: these are static assets, not modules.
const read = (name: string) => readFileSync(`public/${name}`, 'utf8')
const running = read('favicon.svg')
const stopped = read('favicon-stopped.svg')
const shapes = (svg: string) =>
  svg.split('\n').filter((line) => /^\s*<(rect|circle)\b/.test(line))

describe('favicon states', () => {
  it('keeps the tile, L and ball geometry identical, so the icon never jumps', () => {
    expect(shapes(stopped)).toEqual(shapes(running))
  })

  it('uses the design ball colour for each theme and state', () => {
    expect(running).toContain('.dot { fill: #4a78ff }')
    expect(running).toMatch(
      /prefers-color-scheme: light[\s\S]*\.dot { fill: #1f4fe0 }/,
    )
    expect(stopped).toContain('.dot { fill: #6f747c }')
    expect(stopped).toMatch(
      /prefers-color-scheme: light[\s\S]*\.dot { fill: #8a9099 }/,
    )
  })

  it('uses the paper tile and ink L in light mode', () => {
    for (const svg of [running, stopped]) {
      expect(svg).toMatch(
        /prefers-color-scheme: light[\s\S]*\.tile { fill: #f4f2ec; stroke: #cfcabb }/,
      )
      expect(svg).toMatch(
        /prefers-color-scheme: light[\s\S]*\.l { fill: #15181e }/,
      )
    }
  })
})
