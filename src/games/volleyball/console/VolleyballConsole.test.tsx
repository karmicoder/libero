import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerBuiltinBoards } from '../../../boards/builtin'
import { registerBuiltinEngines } from '../../../engines/builtin'
import { EngineRegistry } from '../../../engines/registry'
import { MatchStore } from '../../../match/MatchStore'
import { defaultVolleyballConfig } from '../config'
import type {
  VolleyballAction,
  VolleyballConfig,
  VolleyballMessage,
  VolleyballState,
} from '../state'
import { VolleyballConsole } from './VolleyballConsole'

type Store = MatchStore<VolleyballState, VolleyballAction, VolleyballMessage>

const registry = new EngineRegistry()
registerBuiltinEngines(registry)
const engine = registry.get<
  VolleyballState,
  VolleyballAction,
  VolleyballMessage,
  VolleyballConfig
>('volleyball')!

function setup(prepare?: (state: VolleyballState) => VolleyballState) {
  const initial = engine.initialState(defaultVolleyballConfig())
  const store: Store = new MatchStore(
    engine,
    prepare ? prepare(initial) : initial,
  )
  render(
    <MemoryRouter>
      <VolleyballConsole
        sportId="volleyball"
        store={store}
        boardConnected={false}
        boardPath="/match/volleyball/board"
      />
    </MemoryRouter>,
  )
  return { store }
}

const score = (side: 'Visitor' | 'Home') =>
  screen.getByLabelText(`${side} score`)
const point = (side: 'Visitor' | 'Home') =>
  screen.getByRole('button', { name: `Point for ${side}` })
const minus = (side: 'Visitor' | 'Home') =>
  screen.getByRole('button', { name: `−1 point from ${side}` })
const statusItems = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((li) => li.textContent)
const serve = (i: number) =>
  screen.getAllByRole('button', { name: /^Serve/ })[i]

describe('VolleyballConsole', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.useRealTimers())

  describe('scoring', () => {
    it('scores a point for the tapped team at once', async () => {
      const { store } = setup()
      const user = userEvent.setup()
      await user.click(point('Home'))
      await user.click(point('Home'))
      await user.click(point('Visitor'))
      expect(score('Home')).toHaveTextContent('2')
      expect(score('Visitor')).toHaveTextContent('1')
      expect(store.getState().current).toEqual({ visitor: 1, home: 2 })
    })

    it('disables point, serve and −1 once the match is finished', () => {
      setup((s) => ({
        ...s,
        status: 'finished',
        current: { visitor: 3, home: 3 },
        completed: [
          { visitor: 0, home: 25, firstServer: 'home' },
          { visitor: 0, home: 25, firstServer: 'visitor' },
          { visitor: 0, home: 25, firstServer: 'home' },
        ],
      }))
      expect(point('Home')).toBeDisabled()
      expect(point('Visitor')).toBeDisabled()
      expect(serve(0)).toBeDisabled()
      expect(minus('Home')).toBeDisabled()
      expect(statusItems()).toEqual(['Match over', 'Home wins', 'Sets 0–3'])
    })
  })

  describe('serve', () => {
    it('picks the first server at 0-0, then follows the point', async () => {
      const { store } = setup()
      const user = userEvent.setup()
      // Visitor is the left column; home serves first by default.
      expect(serve(0)).toHaveAttribute('aria-pressed', 'false')
      expect(serve(1)).toHaveAttribute('aria-pressed', 'true')
      expect(serve(0)).toHaveTextContent('Serve first')

      await user.click(serve(0))
      expect(store.getState().serving).toBe('visitor')
      expect(store.getState().firstServer).toBe('visitor')
      expect(serve(0)).toHaveAttribute('aria-pressed', 'true')

      await user.click(point('Home'))
      expect(serve(1)).toHaveAttribute('aria-pressed', 'true')
      expect(serve(1)).toHaveTextContent(/^Serve$/)
      expect(store.getState().firstServer).toBe('visitor')
    })
  })

  describe('−1', () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))

    it('shows the lower score at once and commits once after 1s', () => {
      const { store } = setup((s) => ({
        ...s,
        current: { visitor: 0, home: 5 },
      }))
      act(() => minus('Home').click())
      act(() => minus('Home').click())
      expect(score('Home')).toHaveTextContent('3')
      expect(store.getState().current.home).toBe(5)

      act(() => vi.advanceTimersByTime(1000))
      expect(store.getState().current.home).toBe(3)
      expect(store.getState().history).toHaveLength(1)
    })

    it('names the pending −1 on Undo and offers Serve first at 0-0', () => {
      setup((s) => ({ ...s, current: { visitor: 0, home: 1 } }))
      expect(serve(0)).toHaveTextContent(/^Serve$/)
      act(() => minus('Home').click())
      expect(serve(0)).toHaveTextContent('Serve first')
      expect(
        screen.getByRole('button', {
          name: 'Undo · Score correction for Home',
        }),
      ).toBeEnabled()
    })

    it('is disabled at 0', () => {
      setup()
      expect(minus('Home')).toBeDisabled()
    })

    it('leaves nothing to redo while pending, since it commits as a new step', () => {
      const { store } = setup((s) => ({
        ...s,
        current: { visitor: 0, home: 5 },
      }))
      act(() => point('Visitor').click())
      act(() =>
        screen
          .getByRole('button', { name: 'Undo · Point for Visitor' })
          .click(),
      )
      expect(
        screen.getByRole('button', { name: 'Redo · Point for Visitor' }),
      ).toBeEnabled()
      act(() => minus('Home').click())
      expect(screen.queryByRole('button', { name: /redo/i })).toBeNull()
      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'y',
            ctrlKey: true,
            bubbles: true,
          }),
        )
      })
      expect(store.getState().current).toEqual({ visitor: 0, home: 4 })
    })

    it('commits a pending −1 before a point', async () => {
      const { store } = setup((s) => ({
        ...s,
        current: { visitor: 0, home: 5 },
      }))
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      await user.click(minus('Home'))
      await user.click(point('Home'))
      expect(store.getState().current.home).toBe(5)
      expect(store.getState().history?.map((h) => h.label)).toEqual([
        'Score correction for Home',
        'Point for Home',
      ])
    })
  })

  describe('Set score keypad', () => {
    const open = (side: 'Visitor' | 'Home') =>
      screen.getByRole('button', { name: `Set score for ${side}` })

    it('applies one absolute score with the on-screen keys', async () => {
      const { store } = setup((s) => ({
        ...s,
        current: { visitor: 3, home: 7 },
      }))
      const user = userEvent.setup()
      await user.click(open('Home'))
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
        'Set score · Home',
      )
      expect(screen.getByLabelText('New score')).toHaveTextContent('7')

      await user.click(screen.getByRole('button', { name: '1' }))
      await user.click(screen.getByRole('button', { name: '2' }))
      expect(screen.getByLabelText('New score')).toHaveTextContent('12')
      await user.click(screen.getByRole('button', { name: 'Apply' }))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(store.getState().current).toEqual({ visitor: 3, home: 12 })
      expect(store.getState().history).toHaveLength(1)
      expect(open('Home')).toHaveFocus()
    })

    it('takes the keyboard: digits, Backspace, Enter applies', async () => {
      const { store } = setup()
      const user = userEvent.setup()
      await user.click(open('Visitor'))
      await user.keyboard('25{Backspace}4{Enter}')
      expect(store.getState().current.visitor).toBe(24)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('cancels with Esc and applies nothing for an empty entry', async () => {
      const { store } = setup((s) => ({
        ...s,
        current: { visitor: 3, home: 7 },
      }))
      const user = userEvent.setup()
      await user.click(open('Home'))
      await user.keyboard('9{Escape}')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(store.getState().current.home).toBe(7)

      await user.click(open('Home'))
      await user.click(screen.getByRole('button', { name: 'Apply' }))
      expect(store.getState().history).toBeUndefined()
    })

    it('is disabled once the match is finished', () => {
      setup((s) => ({ ...s, status: 'finished' }))
      expect(open('Home')).toBeDisabled()
    })
  })

  describe('End set', () => {
    const endSet = () => screen.getByRole('button', { name: 'End set' })

    it('asks "<Team> has won set N?" at the threshold and closes the set', async () => {
      const { store } = setup((s) => ({
        ...s,
        current: { visitor: 25, home: 20 },
      }))
      const user = userEvent.setup()
      expect(screen.getByText('Visitor has won set 1?')).toBeInTheDocument()
      await user.click(endSet())
      expect(store.getState().completed).toHaveLength(1)
      expect(store.getState().current).toEqual({ visitor: 0, home: 0 })
      expect(screen.queryByText(/has won set/)).not.toBeInTheDocument()
    })

    it('does not ask below the threshold but offers End set early', async () => {
      const { store } = setup((s) => ({
        ...s,
        current: { visitor: 10, home: 12 },
      }))
      const user = userEvent.setup()
      expect(screen.queryByText(/has won set/)).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'End set early' }))
      expect(store.getState().completed).toEqual([
        { visitor: 10, home: 12, firstServer: 'home' },
      ])
    })

    it('offers nothing when the score is tied', () => {
      setup()
      expect(screen.queryByRole('button', { name: /End set/ })).toBeNull()
    })

    it('commits a pending −1 before ending the set', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const { store } = setup((s) => ({
        ...s,
        current: { visitor: 27, home: 20 },
      }))
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      await user.click(minus('Visitor'))
      await user.click(endSet())
      expect(store.getState().completed[0]).toMatchObject({ visitor: 26 })
    })

    it('follows a pending −1: no longer asks once it drops below the target', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      setup((s) => ({ ...s, current: { visitor: 26, home: 24 } }))
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      expect(screen.getByText('Visitor has won set 1?')).toBeInTheDocument()
      await user.click(minus('Visitor'))
      expect(screen.queryByText(/has won set/)).not.toBeInTheDocument()
    })

    it('says who wins the match when the last set closes', async () => {
      const { store } = setup((s) => ({
        ...s,
        completed: [
          { visitor: 25, home: 20, firstServer: 'home' },
          { visitor: 25, home: 20, firstServer: 'visitor' },
        ],
        current: { visitor: 25, home: 20 },
      }))
      const user = userEvent.setup()
      await user.click(endSet())
      expect(store.getState().status).toBe('finished')
      expect(screen.getByText('Visitor wins the match')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /End set/ })).toBeNull()
    })
  })

  describe('status line', () => {
    it('shows set number, target and sets won', () => {
      setup((s) => ({
        ...s,
        completed: [{ visitor: 25, home: 20, firstServer: 'home' }],
      }))
      expect(statusItems()).toEqual(['Set 2', 'First to 25', 'Sets 1–0'])
    })

    it('tags the decider with its target', () => {
      setup((s) => ({
        ...s,
        completed: [
          { visitor: 25, home: 20, firstServer: 'home' },
          { visitor: 20, home: 25, firstServer: 'visitor' },
          { visitor: 25, home: 20, firstServer: 'home' },
          { visitor: 20, home: 25, firstServer: 'visitor' },
        ],
      }))
      expect(statusItems()).toEqual([
        'Set 5',
        'Decider',
        'First to 15',
        'Sets 2–2',
      ])
    })
  })

  describe('undo', () => {
    it('names the last step, undoes it from the button and with Ctrl+Z', async () => {
      const { store } = setup()
      const user = userEvent.setup()
      expect(
        screen.getByRole('button', { name: 'Nothing to undo' }),
      ).toBeDisabled()

      await user.click(point('Home'))
      await user.click(point('Visitor'))
      await user.click(
        screen.getByRole('button', { name: 'Undo · Point for Visitor' }),
      )
      expect(store.getState().current).toEqual({ visitor: 0, home: 1 })
      expect(screen.getByText('Undid point for visitor')).toBeInTheDocument()

      await user.keyboard('{Control>}z{/Control}')
      expect(store.getState().current).toEqual({ visitor: 0, home: 0 })
    })

    it('leaves Ctrl+Z alone in a text field', async () => {
      const { store } = setup()
      const user = userEvent.setup()
      await user.click(point('Home'))
      const input = document.createElement('input')
      document.body.append(input)
      input.focus()
      await user.keyboard('{Control>}z{/Control}')
      expect(store.getState().current.home).toBe(1)
      input.remove()
    })
  })

  describe('redo', () => {
    it('names the undone step, redoes it from the button and with the keys', async () => {
      const { store } = setup()
      const user = userEvent.setup()
      expect(screen.queryByRole('button', { name: /redo/i })).toBeNull()

      await user.click(point('Home'))
      await user.click(point('Visitor'))
      const before = store.getState()
      await user.keyboard('{Control>}z{/Control}')
      await user.keyboard('{Control>}z{/Control}')
      await user.click(
        screen.getByRole('button', { name: 'Redo · Point for Home' }),
      )
      expect(store.getState().current).toEqual({ visitor: 0, home: 1 })
      expect(screen.getByText('Redid point for home')).toBeInTheDocument()

      await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}')
      expect(store.getState()).toEqual(before)
      await user.keyboard('{Control>}z{/Control}')
      await user.keyboard('{Control>}y{/Control}')
      expect(store.getState()).toEqual(before)
      expect(screen.queryByRole('button', { name: /redo/i })).toBeNull()
    })

    it('is cleared by a new point', async () => {
      const { store } = setup()
      const user = userEvent.setup()
      await user.click(point('Home'))
      await user.keyboard('{Control>}z{/Control}')
      await user.click(point('Visitor'))
      expect(screen.queryByRole('button', { name: /redo/i })).toBeNull()
      await user.keyboard('{Control>}y{/Control}')
      expect(store.getState().current).toEqual({ visitor: 1, home: 0 })
    })
  })

  describe('team names', () => {
    it('edits each name inline', async () => {
      const { store } = setup()
      const user = userEvent.setup()
      const input = screen.getByRole('textbox', { name: 'Home team name' })
      await user.clear(input)
      await user.type(input, 'Lions')
      expect(store.getState().teams.home.name).toBe('Lions')
      expect(
        screen.getByRole('button', { name: 'Point for Lions' }),
      ).toBeInTheDocument()
      expect(store.getState().teams.visitor.name).toBe('Visitor')
    })
  })

  describe('settings', () => {
    const open = async () => {
      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: 'Settings' }))
      return user
    }

    it('replaces the columns and applies the saved rules mid-match', async () => {
      const { store } = setup()
      const user = userEvent.setup()
      await user.click(point('Home'))
      await user.click(screen.getByRole('button', { name: 'Settings' }))
      expect(screen.queryByRole('button', { name: /^Point for/ })).toBeNull()
      const target = screen.getByRole('spinbutton', { name: /^Points per set/ })
      await user.clear(target)
      await user.type(target, '21')
      await user.click(screen.getByRole('button', { name: 'Save' }))
      expect(store.getState().config.pointsPerSet).toBe(21)
      expect(store.getState().current.home).toBe(1)
      expect(screen.getByText('Settings saved')).toBeInTheDocument()
      expect(screen.getByText(/First to 21/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Settings' })).toHaveFocus()
    })

    it('cancel leaves the config alone', async () => {
      const { store } = setup()
      const user = await open()
      await user.clear(screen.getByRole('spinbutton', { name: /^Win by/ }))
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(store.getState().config).toEqual(defaultVolleyballConfig())
      expect(point('Home')).toBeInTheDocument()
    })
  })

  describe('scoreboard layout', () => {
    beforeEach(() => {
      localStorage.clear()
      registerBuiltinBoards()
    })

    it('lists the other layouts and remembers the choice', async () => {
      setup()
      const user = userEvent.setup()
      expect(
        screen.getByRole('link', { name: 'Open scoreboard · Full' }),
      ).toHaveAttribute('href', '/match/volleyball/board')

      await user.click(
        screen.getByRole('button', { name: 'Scoreboard layout' }),
      )
      const menu = screen.getByRole('menu', {
        name: 'Other scoreboard layouts',
      })
      expect(
        within(menu)
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual(['Minimal'])

      await user.click(
        within(menu).getByRole('menuitem', { name: 'Minimal' }),
      )
      expect(localStorage.getItem('libero:board-layout:volleyball')).toBe(
        'minimal',
      )
      expect(screen.queryByRole('menu')).toBeNull()
      expect(
        screen.getByRole('link', { name: 'Open scoreboard · Minimal' }),
      ).toHaveAttribute('href', '/match/volleyball/board?layout=minimal')
    })

    it('opens the remembered layout', () => {
      localStorage.setItem('libero:board-layout:volleyball', 'minimal')
      setup()
      expect(
        screen.getByRole('link', { name: 'Open scoreboard · Minimal' }),
      ).toHaveAttribute('href', '/match/volleyball/board?layout=minimal')
    })

    it('falls back to the default for a layout that no longer exists', () => {
      localStorage.setItem('libero:board-layout:volleyball', 'neon')
      setup()
      expect(
        screen.getByRole('link', { name: 'Open scoreboard · Full' }),
      ).toHaveAttribute('href', '/match/volleyball/board')
    })

    it('closes the list on Escape and returns to the arrow', async () => {
      setup()
      const user = userEvent.setup()
      const toggle = screen.getByRole('button', { name: 'Scoreboard layout' })
      await user.click(toggle)
      expect(screen.getByRole('menu')).toBeInTheDocument()
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('menu')).toBeNull()
      expect(toggle).toHaveFocus()
    })
  })

  it('shows board status and links to the scoreboard', () => {
    setup()
    expect(screen.getByText('No board connected')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Open scoreboard/ }),
    ).toHaveAttribute('href', '/match/volleyball/board')
  })
})
