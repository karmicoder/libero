import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { defaultVolleyballConfig } from '../config'
import type { ClosedSet, VolleyballState } from '../state'
import { VolleyballMinimalBoard } from './VolleyballMinimalBoard'

const state = (patch: Partial<VolleyballState> = {}): VolleyballState => ({
  config: defaultVolleyballConfig(),
  teams: { visitor: { name: 'Rovers' }, home: { name: 'United' } },
  completed: [],
  current: { visitor: 12, home: 14 },
  firstServer: 'home',
  serving: 'home',
  status: 'in-play',
  ...patch,
})

const closed = (visitor: number, home: number): ClosedSet => ({
  visitor,
  home,
  firstServer: 'visitor',
})

const board = (s: VolleyballState) => (
  <VolleyballMinimalBoard
    state={s}
    connected
    subscribeNotices={() => () => {}}
  />
)

function renderBoard(s: VolleyballState) {
  return render(board(s))
}

const rolling = (label: string) =>
  Array.from(screen.getByLabelText(label).querySelectorAll('[data-prev]')).map(
    (el) => el.getAttribute('data-prev'),
  )

describe('VolleyballMinimalBoard', () => {
  it('shows team names, the live score and the set pips', () => {
    renderBoard(state())
    expect(screen.getByRole('heading', { name: 'Rovers' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'United' })).toBeInTheDocument()
    expect(screen.getByLabelText('Visitor score')).toHaveTextContent('12')
    expect(screen.getByLabelText('Home score')).toHaveTextContent('14')
    expect(
      screen.getAllByRole('img', { name: '0 of 3 sets won' }),
    ).toHaveLength(2)
  })

  it('has no set column or completed-set list', () => {
    renderBoard(state({ completed: [closed(25, 21)] }))
    expect(screen.queryByRole('region', { name: 'Set' })).toBeNull()
    expect(screen.queryByRole('list', { name: 'Completed sets' })).toBeNull()
  })

  it('shows the serve indicator on the serving side only', () => {
    renderBoard(state({ serving: 'visitor' }))
    const visitor = screen.getByRole('region', { name: 'Visitor team' })
    const home = screen.getByRole('region', { name: 'Home team' })
    expect(
      within(visitor).getByRole('img', { name: 'Serving' }),
    ).toBeInTheDocument()
    expect(within(home).queryByRole('img', { name: 'Serving' })).toBeNull()
  })

  it('shows the sets won in place of the live score when the match is over', () => {
    renderBoard(
      state({
        status: 'finished',
        current: { visitor: 0, home: 0 },
        completed: [closed(25, 21), closed(22, 25), closed(25, 20)],
      }),
    )
    expect(screen.getByLabelText('Visitor sets won')).toHaveTextContent('2')
    expect(screen.getByLabelText('Home sets won')).toHaveTextContent('1')
    expect(screen.queryByLabelText('Visitor score')).toBeNull()
    expect(screen.queryByText('Serving')).toBeNull()
  })

  it('says when the console is disconnected', () => {
    render(
      <VolleyballMinimalBoard
        state={state()}
        connected={false}
        subscribeNotices={() => () => {}}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      'Disconnected from console',
    )
  })

  it('rolls the digit of the side that scored', () => {
    const view = renderBoard(state())
    view.rerender(board(state({ current: { visitor: 13, home: 14 } })))
    expect(rolling('Visitor score')).toEqual(['2'])
    expect(rolling('Home score')).toEqual([])
  })

  it('draws a closed set over the truthful 0-0 and pops the new pip', () => {
    const view = renderBoard(state({ current: { visitor: 25, home: 21 } }))
    view.rerender(
      board(
        state({
          current: { visitor: 0, home: 0 },
          completed: [closed(25, 21)],
        }),
      ),
    )
    const visitor = screen.getByRole('region', { name: 'Visitor team' })
    expect(screen.getByLabelText('Visitor score')).toHaveTextContent('0')
    expect(visitor.querySelector('[class*="ghost"]')).toHaveTextContent('25')
    expect(visitor.querySelector('[class*="pipPop"]')).not.toBeNull()
  })
})
