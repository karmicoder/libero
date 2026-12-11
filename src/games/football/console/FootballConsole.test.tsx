import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerBuiltinBoards } from '../../../boards/builtin'
import { registerBuiltinEngines } from '../../../engines/builtin'
import { EngineRegistry } from '../../../engines/registry'
import { MatchStore } from '../../../match/MatchStore'
import { defaultMatchConfig } from '../config'
import type {
  FootballAction,
  FootballMessage,
  FootballState,
  MatchConfig,
} from '../state'
import { FootballConsole } from './FootballConsole'

type Store = MatchStore<FootballState, FootballAction, FootballMessage>

const registry = new EngineRegistry()
registerBuiltinEngines(registry)
registerBuiltinBoards()
const engine = registry.get<
  FootballState,
  FootballAction,
  FootballMessage,
  MatchConfig
>('football')!

function setup(
  config: MatchConfig = defaultMatchConfig(),
  boardConnected = false,
) {
  const store: Store = new MatchStore(engine, engine.initialState(config))
  render(
    <MemoryRouter>
      <FootballConsole
        sportId="football"
        store={store}
        boardConnected={boardConnected}
        boardPath="/match/football/board"
      />
    </MemoryRouter>,
  )
  return { store, user: userEvent.setup() }
}

const score = (side: 'Visitor' | 'Home') =>
  screen.getByLabelText(`${side} score`)
const primary = () =>
  screen.getByRole('button', { name: /^(start|resume|pause)/i })

describe('FootballConsole', () => {
  beforeEach(() => window.getSelection()?.removeAllRanges())

  describe('score', () => {
    /** Scores for a team and dismisses the goal sheet that opens. */
    const scoreGoal = async (
      user: ReturnType<typeof userEvent.setup>,
      team: 'Home' | 'Visitor',
    ) => {
      await user.click(screen.getByRole('button', { name: `Goal for ${team}` }))
      await user.click(screen.getByRole('button', { name: 'Skip details' }))
    }

    it('adds and removes goals per team', async () => {
      const { store, user } = setup()
      await scoreGoal(user, 'Home')
      await scoreGoal(user, 'Home')
      await scoreGoal(user, 'Visitor')
      expect(score('Home')).toHaveTextContent('2')
      expect(score('Visitor')).toHaveTextContent('1')

      await user.click(
        screen.getByRole('button', { name: 'Remove goal for Home' }),
      )
      expect(score('Home')).toHaveTextContent('1')
      expect(store.getState().events).toHaveLength(2)
    })

    it('disables remove at 0', () => {
      setup()
      expect(
        screen.getByRole('button', { name: 'Remove goal for Home' }),
      ).toBeDisabled()
    })

    it('logs goals in the team’s recent events', async () => {
      const { user } = setup()
      await scoreGoal(user, 'Home')
      const home = screen.getByRole('region', { name: 'Home team' })
      expect(within(home).getByText('0′ Goal')).toBeInTheDocument()
      const visitor = screen.getByRole('region', { name: 'Visitor team' })
      expect(within(visitor).getByText('None yet')).toBeInTheDocument()
    })
  })

  describe('goal sheet', () => {
    const plus = (team: 'Home' | 'Visitor') =>
      screen.getByRole('button', { name: `Goal for ${team}` })
    const sheet = () => screen.queryByRole('dialog')
    const key = (name: string) => screen.getByRole('button', { name })

    function withNotices() {
      const ctx = setup()
      const notices: FootballMessage[] = []
      ctx.store.subscribeNotices((m) => notices.push(m))
      return { ...ctx, notices }
    }

    it('scores at once, then opens the sheet in that team’s column', async () => {
      const { user } = setup()
      await user.click(plus('Home'))
      expect(score('Home')).toHaveTextContent('1')
      const home = screen.getByRole('region', { name: 'Home team' })
      expect(within(home).getByRole('dialog')).toHaveAccessibleName(
        'Step 1 of 2 · Scorer',
      )
      const visitor = screen.getByRole('region', { name: 'Visitor team' })
      expect(within(visitor).queryByRole('dialog')).toBeNull()
    })

    it('does not announce the goal until details are committed', async () => {
      const { user, notices } = withNotices()
      await user.click(plus('Home'))
      expect(notices).toEqual([])
    })

    it('Done announces the goal with scorer and assist', async () => {
      const { user, store, notices } = withNotices()
      await user.click(plus('Visitor'))
      await user.click(key('9'))
      await user.click(key('Next ›'))
      await user.click(key('1'))
      await user.click(key('0'))
      await user.click(key('Done'))

      expect(sheet()).toBeNull()
      expect(notices).toMatchObject([
        { type: 'goal-scored', team: 'visitor', scorer: 9, assist: 10 },
      ])
      expect(store.getState().events[0]).toMatchObject({
        scorer: 9,
        assist: 10,
      })
    })

    it('No assist announces the goal with the scorer only', async () => {
      const { user, notices } = withNotices()
      await user.click(plus('Home'))
      await user.click(key('7'))
      await user.click(key('Next ›'))
      await user.click(key('No assist'))
      expect(notices).toHaveLength(1)
      expect(notices[0]).toMatchObject({ scorer: 7 })
      expect(notices[0]).not.toHaveProperty('assist')
    })

    it('Skip details keeps the goal but fires no banner', async () => {
      const { user, store, notices } = withNotices()
      await user.click(plus('Home'))
      await user.click(key('Skip details'))
      expect(sheet()).toBeNull()
      expect(notices).toEqual([])
      expect(store.getState().teams.home.score).toBe(1)
      expect(store.getState().events[0]).not.toHaveProperty('scorer')
    })

    it('Escape skips the same way', async () => {
      const { user, notices } = withNotices()
      await user.click(plus('Home'))
      await user.keyboard('{Escape}')
      expect(sheet()).toBeNull()
      expect(notices).toEqual([])
    })

    it('lets the scorer jump back from the assist step', async () => {
      const { user, store } = setup()
      await user.click(plus('Home'))
      await user.click(key('Next ›'))
      await user.click(key('4'))
      await user.click(screen.getByRole('button', { name: /^Scorer/ }))
      await user.click(key('9'))
      await user.click(screen.getByRole('button', { name: /^Assist/ }))
      await user.click(key('Done'))
      expect(store.getState().events[0]).toMatchObject({ scorer: 9, assist: 4 })
    })

    it('finishes from the keyboard without reopening', async () => {
      const { user, store, notices } = withNotices()
      await user.click(plus('Home'))
      await user.keyboard('9{Enter}10{Enter}')
      // Closing hands focus to "+"; that Enter must not press it again.
      expect(sheet()).toBeNull()
      expect(store.getState().teams.home.score).toBe(1)
      expect(notices).toMatchObject([
        { type: 'goal-scored', scorer: 9, assist: 10 },
      ])
    })

    it('takes focus when it opens and returns it to the + button', async () => {
      const { user } = setup()
      await user.click(plus('Home'))
      expect(screen.getByRole('button', { name: /^Scorer/ })).toHaveFocus()
      await user.click(key('Skip details'))
      expect(plus('Home')).toHaveFocus()
    })

    it('makes the covered column inert while it is open', async () => {
      const { user } = setup()
      await user.click(plus('Home'))
      const home = screen.getByRole('region', { name: 'Home team' })
      const covered = home.querySelector('[inert]')
      expect(covered).not.toBeNull()
      expect(covered).toContainElement(plus('Home'))
      // The other team's column stays usable.
      const visitor = screen.getByRole('region', { name: 'Visitor team' })
      expect(visitor.querySelector('[inert]')).toBeNull()
    })

    it('closes if its goal is removed meanwhile', async () => {
      const { user, store } = setup()
      await user.click(plus('Home'))
      store.dispatch({ type: 'remove-goal', team: 'home' })
      // Re-render happens via the store subscription.
      await screen.findByRole('button', { name: 'Goal for Home' })
      expect(sheet()).toBeNull()
    })

    it('a second goal for the other team replaces the first sheet', async () => {
      const { user, notices } = withNotices()
      await user.click(plus('Home'))
      await user.click(plus('Visitor'))
      const dialogs = screen.getAllByRole('dialog')
      expect(dialogs).toHaveLength(1)
      expect(
        within(screen.getByRole('region', { name: 'Visitor team' })).getByRole(
          'dialog',
        ),
      ).toBeInTheDocument()
      // The first goal was left without details: counted, never announced.
      expect(notices).toEqual([])
      expect(score('Home')).toHaveTextContent('1')
    })
  })

  describe('team names', () => {
    it('edits a team name into state', async () => {
      const { store, user } = setup()
      const input = screen.getByRole('textbox', { name: 'Home team name' })
      await user.clear(input)
      await user.type(input, 'Reds')
      expect(store.getState().teams.home.name).toBe('Reds')
      expect(
        screen.getByRole('button', { name: 'Goal for Reds' }),
      ).toBeInTheDocument()
    })
  })

  describe('clock', () => {
    it('starts, pauses and resumes with matching labels and status', async () => {
      const { store, user } = setup()
      expect(primary()).toHaveTextContent('Start')
      expect(screen.getByText('Paused')).toBeInTheDocument()

      await user.click(primary())
      expect(primary()).toHaveTextContent('Pause')
      expect(screen.getByText('Running')).toBeInTheDocument()
      expect(store.getState().clock.runningSince).not.toBeNull()

      await user.click(primary())
      expect(primary()).toHaveTextContent('Resume')
      expect(screen.getByText('Paused')).toBeInTheDocument()
    })

    it('shows the match time, past 99 minutes too', () => {
      const store: Store = new MatchStore(
        engine,
        engine.reduce(engine.initialState(defaultMatchConfig()), {
          type: 'set-clock',
          minutes: 105,
          seconds: 37,
          at: 0,
        }).state,
      )
      render(
        <MemoryRouter>
          <FootballConsole
            sportId="football"
            store={store}
            boardConnected={false}
            boardPath="/b"
          />
        </MemoryRouter>,
      )
      expect(screen.getByText('105:37')).toBeInTheDocument()
    })

    it('offers to start the next period from a break', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('radio', { name: /HT/ }))
      expect(primary()).toHaveTextContent('Start 2nd half')
      await user.click(primary())
      expect(screen.getByRole('radio', { name: /2H/ })).toBeChecked()
      expect(screen.getByText('Running')).toBeInTheDocument()
    })

    it('disables the clock in a shootout', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('radio', { name: /PEN/ }))
      expect(primary()).toBeDisabled()
      expect(screen.getByText('No clock in penalties')).toBeInTheDocument()
    })
  })

  describe('period selector', () => {
    it('shows a chip per configured period and moves to the clicked one', async () => {
      const { store, user } = setup()
      expect(screen.getAllByRole('radio')).toHaveLength(
        defaultMatchConfig().periods.length,
      )
      await user.click(screen.getByRole('radio', { name: /2H/ }))
      expect(store.getState().periodId).toBe('h2')
      expect(screen.getByText('45:00')).toBeInTheDocument()
    })
  })

  describe('set clock', () => {
    const open = (user: ReturnType<typeof userEvent.setup>) =>
      user.click(screen.getByRole('button', { name: 'Set clock' }))

    it('sets the clock, closes the sheet and toasts', async () => {
      const { store, user } = setup()
      await open(user)
      await user.keyboard('4500')
      await user.click(screen.getByRole('button', { name: 'Apply' }))
      expect(store.getState().clock).toEqual({
        baseSeconds: 45 * 60,
        runningSince: null,
      })
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByText('Clock set to 45:00')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Set clock' })).toHaveFocus()
    })

    it('does not start the clock when Space is pressed in the sheet', async () => {
      const { store, user } = setup()
      await open(user)
      await user.keyboard(' ')
      expect(store.getState().clock.runningSince).toBeNull()
    })

    it('leaves the clock alone on cancel or an empty entry', async () => {
      const { store, user } = setup()
      await open(user)
      await user.keyboard('1234')
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await open(user)
      await user.click(screen.getByRole('button', { name: 'Apply' }))
      expect(store.getState().clock.baseSeconds).toBe(0)
      expect(screen.queryByText(/Clock set to/)).toBeNull()
    })

    it('offers presets from the configured periods', async () => {
      const config = defaultMatchConfig()
      config.periods = config.periods.slice(0, 3)
      const { user } = setup(config)
      await open(user)
      const presets = screen.getByRole('group', { name: 'Presets' })
      expect(within(presets).getAllByRole('button')).toHaveLength(2)
      expect(within(presets).getByText('45:00')).toBeInTheDocument()
    })

    it('is unavailable in a shootout', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('radio', { name: /PEN/ }))
      expect(screen.getByRole('button', { name: 'Set clock' })).toBeDisabled()
    })
  })

  describe('system clock changes', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    const clockText = () => screen.getByRole('time').textContent

    it('leaves the match clock alone and warns when the system clock jumps', () => {
      const { store } = setup()
      act(() => store.dispatch({ type: 'start-clock', at: performance.now() }))
      act(() => void vi.advanceTimersByTime(5_000))
      expect(clockText()).toBe('00:05')

      // The wall clock jumps forward a day while the monotonic clock carries on.
      act(() => vi.setSystemTime(Date.now() + 86_400_000))
      act(() => void vi.advanceTimersByTime(1_000))
      expect(clockText()).toBe('00:06')
      expect(screen.getByRole('alert')).toHaveTextContent(/jumped forward/)

      act(() => vi.setSystemTime(Date.now() - 2 * 86_400_000))
      act(() => void vi.advanceTimersByTime(1_000))
      expect(clockText()).toBe('00:07')
      expect(screen.getByRole('alert')).toHaveTextContent(/moved back/)
    })

    it('stays quiet when nothing changed, and warns only while running', () => {
      const { store } = setup()
      act(() => void vi.advanceTimersByTime(10_000))
      act(() => vi.setSystemTime(Date.now() + 3_600_000))
      act(() => void vi.advanceTimersByTime(2_000))
      expect(screen.queryByRole('alert')).toBeNull()
      act(() => store.dispatch({ type: 'start-clock', at: performance.now() }))
      act(() => void vi.advanceTimersByTime(3_000))
      expect(screen.queryByRole('alert')).toBeNull()
    })
  })

  describe('stoppage time', () => {
    // The control settles for 1000 ms before it commits, so these run on fake
    // timers. fireEvent, because userEvent's own waits hang under them.
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => {
      vi.useRealTimers()
      vi.restoreAllMocks()
    })

    const setupFake = setup
    const settle = () => act(() => vi.advanceTimersByTime(1000))

    it('increments and decrements, never below 0', () => {
      const { store } = setupFake()
      const less = screen.getByRole('button', {
        name: 'Decrease stoppage time',
      })
      const more = screen.getByRole('button', {
        name: 'Increase stoppage time',
      })
      expect(less).toBeDisabled()
      fireEvent.click(more)
      fireEvent.click(more)
      expect(screen.getByText('+2′')).toBeInTheDocument()
      settle()
      expect(store.getState().stoppageMinutes).toBe(2)
      fireEvent.click(less)
      settle()
      expect(store.getState().stoppageMinutes).toBe(1)
    })

    it('commits several presses as one change after the delay', () => {
      const reduce = vi.spyOn(engine, 'reduce')
      const { store } = setupFake()
      const types = () => reduce.mock.calls.map(([, action]) => action.type)
      const more = screen.getByRole('button', {
        name: 'Increase stoppage time',
      })
      fireEvent.click(more)
      fireEvent.click(more)
      fireEvent.click(more)
      // The console shows +3′ at once; the store (and so the board) hasn't.
      expect(screen.getByText(/\+3′/)).toBeInTheDocument()
      expect(store.getState().stoppageMinutes).toBeNull()
      expect(types()).toEqual([])
      settle()
      expect(reduce).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
        type: 'set-stoppage',
        minutes: 3,
      })
      expect(store.getState().stoppageMinutes).toBe(3)
    })

    it('marks the value as pending until it is committed', () => {
      setupFake()
      fireEvent.click(
        screen.getByRole('button', { name: 'Increase stoppage time' }),
      )
      const value = screen.getByText(/\+1′/)
      expect(value).toHaveAttribute('data-pending')
      expect(value).toHaveTextContent('not yet shown on the board')
      settle()
      expect(value).not.toHaveAttribute('data-pending')
    })

    it('commits nothing when presses cancel out', () => {
      const reduce = vi.spyOn(engine, 'reduce')
      setupFake()
      const types = () => reduce.mock.calls.map(([, action]) => action.type)
      fireEvent.click(
        screen.getByRole('button', { name: 'Increase stoppage time' }),
      )
      fireEvent.click(
        screen.getByRole('button', { name: 'Decrease stoppage time' }),
      )
      settle()
      expect(types()).toEqual([])
    })

    it('commits at once when focus leaves the control', () => {
      const { store } = setupFake()
      const more = screen.getByRole('button', {
        name: 'Increase stoppage time',
      })
      act(() => more.focus())
      fireEvent.click(more)
      act(() => screen.getByRole('button', { name: 'Set clock' }).focus())
      expect(store.getState().stoppageMinutes).toBe(1)
    })

    it('commits before a period change resets it', () => {
      const reduce = vi.spyOn(engine, 'reduce')
      setupFake()
      const types = () => reduce.mock.calls.map(([, action]) => action.type)
      fireEvent.click(
        screen.getByRole('button', { name: 'Increase stoppage time' }),
      )
      fireEvent.click(screen.getByRole('radio', { name: /HT/ }))
      expect(types()).toEqual(['set-stoppage', 'set-period'])
    })

    it('reads off at 0 and stops at 15', () => {
      const { store } = setupFake()
      const more = screen.getByRole('button', {
        name: 'Increase stoppage time',
      })
      expect(screen.getByText('off')).toBeInTheDocument()
      for (let i = 0; i < 15; i++) fireEvent.click(more)
      expect(screen.getByText(/\+15′/)).toBeInTheDocument()
      expect(more).toBeDisabled()
      settle()
      expect(store.getState().stoppageMinutes).toBe(15)
    })

    it('is disabled outside play periods', () => {
      setupFake()
      fireEvent.click(screen.getByRole('radio', { name: /HT/ }))
      expect(
        screen.getByRole('button', { name: 'Increase stoppage time' }),
      ).toBeDisabled()
    })

    it('is hidden when disabled in the config', () => {
      setup({ ...defaultMatchConfig(), stoppageTime: { enabled: false } })
      expect(screen.queryByText('Stoppage time')).toBeNull()
    })
  })

  describe('substitutions', () => {
    it('shows pips for the per-period limit', () => {
      setup()
      expect(
        screen.getAllByRole('img', { name: '5 of 5 left this period' }),
      ).toHaveLength(2)
    })

    it('records a substitution, drops a pip and returns focus', async () => {
      const { store, user } = setup()
      const home = within(screen.getByRole('region', { name: 'Home team' }))
      await user.click(home.getByRole('button', { name: 'Substitution' }))
      expect(screen.getByText('Substitution · Home')).toBeInTheDocument()
      await user.keyboard('7{Enter}12{Enter}')
      await user.click(screen.getByRole('button', { name: /^Confirm/ }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(store.getState().subsRemaining).toEqual({ visitor: 5, home: 4 })
      expect(store.getState().events.at(-1)).toMatchObject({
        type: 'substitution',
        team: 'home',
        pairs: [{ off: 7, on: 12 }],
      })
      expect(home.getByRole('button', { name: 'Substitution' })).toHaveFocus()
    })

    it('shows one sheet at a time', async () => {
      const { user } = setup()
      const home = within(screen.getByRole('region', { name: 'Home team' }))
      await user.click(home.getByRole('button', { name: 'Substitution' }))
      const visitor = within(
        screen.getByRole('region', { name: 'Visitor team' }),
      )
      await user.click(visitor.getByRole('button', { name: 'Card' }))
      expect(screen.getAllByRole('dialog')).toHaveLength(1)
      expect(screen.getByText('Card · Visitor')).toBeInTheDocument()
    })

    it('hides substitution controls when disabled', () => {
      setup({
        ...defaultMatchConfig(),
        substitutions: { enabled: false },
      })
      expect(screen.queryByRole('button', { name: 'Substitution' })).toBeNull()
      expect(screen.queryByRole('img', { name: /left this period/ })).toBeNull()
      expect(screen.queryByRole('button', { name: /subs left/ })).toBeNull()
    })

    it('hides the subs-left control when subs are unlimited', () => {
      setup({
        ...defaultMatchConfig(),
        substitutions: { enabled: true },
      })
      expect(screen.queryByRole('button', { name: /subs left/ })).toBeNull()
    })
  })

  describe('adjusting subs left', () => {
    // Repeated presses settle for 1000 ms before they commit (like stoppage
    // time), so these run on fake timers with fireEvent.
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => {
      vi.useRealTimers()
      vi.restoreAllMocks()
    })

    const settle = () => act(() => vi.advanceTimersByTime(1000))
    const home = () => within(screen.getByRole('region', { name: 'Home team' }))
    const less = () =>
      home().getByRole('button', { name: 'Decrease subs left for Home' })
    const more = () =>
      home().getByRole('button', { name: 'Increase subs left for Home' })

    it('commits several presses as one set-subs-remaining for that team', () => {
      const reduce = vi.spyOn(engine, 'reduce')
      const { store } = setup()
      fireEvent.click(less())
      fireEvent.click(less())
      // The console shows 3 at once; the store (and so the board) hasn't.
      expect(
        home().getByRole('img', { name: /^3 of 5 left this period/ }),
      ).toBeInTheDocument()
      expect(store.getState().subsRemaining).toEqual({ visitor: 5, home: 5 })
      settle()
      expect(reduce).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
        type: 'set-subs-remaining',
        team: 'home',
        remaining: 3,
      })
      expect(store.getState().subsRemaining).toEqual({ visitor: 5, home: 3 })
      expect(
        home().getByRole('img', { name: '3 of 5 left this period' }),
      ).toBeInTheDocument()
    })

    it('marks the count as pending until it is committed', () => {
      setup()
      fireEvent.click(less())
      expect(
        home().getByRole('img', {
          name: '4 of 5 left this period (not yet shown on the board)',
        }),
      ).toBeInTheDocument()
      settle()
      expect(
        home().getByRole('img', { name: '4 of 5 left this period' }),
      ).toBeInTheDocument()
    })

    it('stays within 0 and the maximum', () => {
      const { store } = setup({
        ...defaultMatchConfig(),
        substitutions: { enabled: true, perPeriod: 3 },
      })
      // The hand-set maximum is the larger of 5 and the limit.
      for (let i = 0; i < 4; i++) fireEvent.click(more())
      expect(more()).toBeDisabled()
      settle()
      expect(store.getState().subsRemaining.home).toBe(5)
      for (let i = 0; i < 6; i++) fireEvent.click(less())
      expect(less()).toBeDisabled()
      settle()
      expect(store.getState().subsRemaining.home).toBe(0)
    })

    it('commits at once when focus leaves the control', () => {
      const { store } = setup()
      act(() => less().focus())
      fireEvent.click(less())
      act(() => home().getByRole('button', { name: 'Card' }).focus())
      expect(store.getState().subsRemaining.home).toBe(4)
    })

    it('commits before a substitution is recorded', () => {
      const reduce = vi.spyOn(engine, 'reduce')
      setup()
      const types = () => reduce.mock.calls.map(([, action]) => action.type)
      fireEvent.click(less())
      fireEvent.click(home().getByRole('button', { name: 'Substitution' }))
      expect(types()).toEqual(['set-subs-remaining'])
    })

    // fireEvent moves no focus, like a Safari click, so no blur flushes these.
    it('commits before a period change resets it', () => {
      const reduce = vi.spyOn(engine, 'reduce')
      const { store } = setup()
      const types = () => reduce.mock.calls.map(([, action]) => action.type)
      fireEvent.click(less())
      fireEvent.click(less())
      fireEvent.click(screen.getByRole('radio', { name: /2H/ }))
      expect(types()).toEqual(['set-subs-remaining', 'set-period'])
      settle()
      // The new play period starts from the full allowance.
      expect(store.getState().subsRemaining.home).toBe(5)
    })

    it('Ctrl+Z takes back the pending change, not the step before it', () => {
      const { store } = setup()
      fireEvent.click(screen.getByRole('button', { name: 'Goal for Home' }))
      fireEvent.click(screen.getByRole('button', { name: 'Skip details' }))
      fireEvent.click(less())
      fireEvent.keyDown(document.body, {
        key: 'z',
        code: 'KeyZ',
        ctrlKey: true,
      })
      settle()
      expect(score('Home')).toHaveTextContent('1')
      expect(store.getState().subsRemaining.home).toBe(5)
    })

    it('is undoable', () => {
      const { store } = setup()
      fireEvent.click(less())
      settle()
      const undo = screen.getByRole('button', { name: /^Undo/ })
      expect(undo).toHaveAccessibleName('Undo · Substitutions left')
      fireEvent.click(undo)
      expect(store.getState().subsRemaining.home).toBe(5)
    })
  })

  describe('undo', () => {
    const undoButton = () =>
      screen.getByRole('button', { name: /^(Undo|Nothing to undo)/ })

    it('is disabled with nothing to undo', () => {
      setup()
      expect(undoButton()).toHaveAccessibleName('Nothing to undo')
      expect(undoButton()).toBeDisabled()
      expect(undoButton().textContent).toBe('')
    })

    it('names the last step and undoes it', async () => {
      const { store, user } = setup()
      await user.click(screen.getByRole('button', { name: 'Goal for Home' }))
      await user.click(screen.getByRole('button', { name: 'Skip details' }))
      expect(undoButton()).toHaveAccessibleName('Undo · Goal')
      // The icon stands in for "Undo ·"; the step stays visible.
      expect(undoButton()).toHaveTextContent(/^Goal$/)
      await user.click(undoButton())
      expect(score('Home')).toHaveTextContent('0')
      expect(store.getState().events).toEqual([])
      expect(screen.getByText('Undid goal')).toBeInTheDocument()
      expect(undoButton()).toBeDisabled()
    })

    it('restarts the toast when the same feedback repeats', () => {
      vi.useFakeTimers()
      try {
        setup()
        // Two goals, so both undos say "Undid goal".
        for (let i = 0; i < 2; i++) {
          fireEvent.click(screen.getByRole('button', { name: 'Goal for Home' }))
          fireEvent.click(screen.getByRole('button', { name: 'Skip details' }))
        }
        fireEvent.click(undoButton())
        expect(screen.getByText('Undid goal')).toBeInTheDocument()
        act(() => vi.advanceTimersByTime(2000))
        fireEvent.click(undoButton())
        // The second message restarts the dwell, so it is still there at 4 s.
        act(() => vi.advanceTimersByTime(2000))
        expect(screen.getByText('Undid goal')).toBeInTheDocument()
        act(() => vi.advanceTimersByTime(1000))
        expect(screen.queryByText('Undid goal')).toBeNull()
      } finally {
        vi.useRealTimers()
      }
    })

    it('leaves a running clock running', async () => {
      const { store, user } = setup()
      await user.click(primary())
      await user.click(screen.getByRole('button', { name: 'Goal for Home' }))
      await user.click(screen.getByRole('button', { name: 'Skip details' }))
      await user.click(undoButton())
      expect(store.getState().clock.runningSince).not.toBeNull()
      expect(screen.getByText('Running')).toBeInTheDocument()
    })

    it('undoes with Ctrl+Z and Cmd+Z', async () => {
      const { user } = setup()
      for (const modifier of ['Control', 'Meta']) {
        await user.click(screen.getByRole('button', { name: 'Goal for Home' }))
        await user.click(screen.getByRole('button', { name: 'Skip details' }))
        expect(score('Home')).toHaveTextContent('1')
        await user.keyboard(`{${modifier}>}z{/${modifier}}`)
        expect(score('Home')).toHaveTextContent('0')
      }
    })

    it('ignores a held key, so it cannot rewind the whole history', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: 'Goal for Home' }))
      await user.click(screen.getByRole('button', { name: 'Skip details' }))
      await user.click(screen.getByRole('button', { name: 'Goal for Home' }))
      await user.click(screen.getByRole('button', { name: 'Skip details' }))
      fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
      fireEvent.keyDown(document.body, {
        key: 'z',
        ctrlKey: true,
        repeat: true,
      })
      fireEvent.keyDown(document.body, {
        key: 'z',
        ctrlKey: true,
        repeat: true,
      })
      await screen.findByText('Undid goal')
      expect(score('Home')).toHaveTextContent('1')
    })

    it('is left to the browser while typing in a text field', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: 'Goal for Home' }))
      await user.click(screen.getByRole('button', { name: 'Skip details' }))
      await user.click(screen.getByRole('textbox', { name: 'Home team name' }))
      await user.keyboard('{Control>}z{/Control}')
      expect(score('Home')).toHaveTextContent('1')
    })

    it('is ignored while a sheet is open', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: 'Goal for Home' }))
      await user.click(screen.getByRole('button', { name: 'Skip details' }))
      await user.click(screen.getAllByRole('button', { name: 'Card' })[0])
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      await user.keyboard('{Control>}z{/Control}')
      expect(score('Home')).toHaveTextContent('1')
    })
  })

  describe('redo', () => {
    const redoButton = () => screen.getByRole('button', { name: /^Redo/ })
    const expectNoRedo = () =>
      expect(screen.queryByRole('button', { name: /redo/i })).toBeNull()
    const undoButton = () => screen.getByRole('button', { name: /^Undo/ })
    const scoreGoal = async (user: ReturnType<typeof setup>['user']) => {
      await user.click(screen.getByRole('button', { name: 'Goal for Home' }))
      await user.click(screen.getByRole('button', { name: 'Skip details' }))
    }

    it('is hidden with nothing to redo', async () => {
      const { user } = setup()
      expectNoRedo()
      await scoreGoal(user)
      expectNoRedo()
    })

    it('is hidden while the settings screen is open', async () => {
      const { user } = setup()
      await scoreGoal(user)
      await user.click(undoButton())
      expect(redoButton()).toBeEnabled()
      await user.click(screen.getByRole('button', { name: 'Settings' }))
      expectNoRedo()
    })

    it('names the undone step and redoes it', async () => {
      const { store, user } = setup()
      await scoreGoal(user)
      const before = store.getState()
      await user.click(undoButton())
      expect(redoButton()).toHaveAccessibleName('Redo · Goal')
      await user.click(redoButton())
      expect(score('Home')).toHaveTextContent('1')
      expect(store.getState()).toEqual(before)
      expect(screen.getByText('Redid goal')).toBeInTheDocument()
      expectNoRedo()
      expect(undoButton()).toHaveAccessibleName('Undo · Goal')
      // The button that was clicked is gone, so focus moves to Undo.
      expect(undoButton()).toHaveFocus()
    })

    it('redoes with Ctrl+Shift+Z, Cmd+Shift+Z and Ctrl+Y', async () => {
      const { user } = setup()
      await scoreGoal(user)
      for (const keys of [
        '{Control>}{Shift>}z{/Shift}{/Control}',
        '{Meta>}{Shift>}z{/Shift}{/Meta}',
        '{Control>}y{/Control}',
      ]) {
        await user.keyboard('{Control>}z{/Control}')
        expect(score('Home')).toHaveTextContent('0')
        await user.keyboard(keys)
        expect(score('Home')).toHaveTextContent('1')
      }
    })

    it('is cleared by a new step', async () => {
      const { user } = setup()
      await scoreGoal(user)
      await user.click(undoButton())
      await user.click(screen.getByRole('button', { name: 'Goal for Visitor' }))
      await user.click(screen.getByRole('button', { name: 'Skip details' }))
      expectNoRedo()
      await user.keyboard('{Control>}y{/Control}')
      expect(score('Home')).toHaveTextContent('0')
    })

    it('ignores a held key', async () => {
      const { user } = setup()
      await scoreGoal(user)
      await scoreGoal(user)
      await user.click(undoButton())
      await user.click(undoButton())
      fireEvent.keyDown(document.body, { key: 'y', ctrlKey: true })
      fireEvent.keyDown(document.body, {
        key: 'y',
        ctrlKey: true,
        repeat: true,
      })
      await screen.findByText('Redid goal')
      expect(score('Home')).toHaveTextContent('1')
    })

    it('is left to the browser in a text field and ignored under a sheet', async () => {
      const { user } = setup()
      await scoreGoal(user)
      await user.click(undoButton())
      await user.click(screen.getByRole('textbox', { name: 'Home team name' }))
      await user.keyboard('{Control>}y{/Control}')
      expect(score('Home')).toHaveTextContent('0')
      await user.click(screen.getAllByRole('button', { name: 'Card' })[0])
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}')
      expect(score('Home')).toHaveTextContent('0')
    })

    it('has nothing to redo while a stoppage-time change is pending', () => {
      vi.useFakeTimers()
      try {
        const { store } = setup()
        fireEvent.click(screen.getByRole('button', { name: 'Goal for Home' }))
        fireEvent.click(screen.getByRole('button', { name: 'Skip details' }))
        fireEvent.click(undoButton())
        fireEvent.click(
          screen.getByRole('button', { name: 'Increase stoppage time' }),
        )
        expectNoRedo()
        fireEvent.keyDown(document.body, { key: 'y', ctrlKey: true })
        // The pending change was committed as the newest step instead.
        expect(store.getState().stoppageMinutes).toBe(1)
        expect(store.getState().teams.home.score).toBe(0)
        expect(undoButton()).toHaveAccessibleName('Undo · Stoppage time')
      } finally {
        vi.useRealTimers()
      }
    })

    it('says so when the step no longer applies', async () => {
      const { store, user } = setup()
      await user.click(screen.getByRole('radio', { name: /HT/ }))
      await user.click(undoButton())
      expect(redoButton()).toHaveAccessibleName('Redo · Period change')
      const config = defaultMatchConfig()
      config.periods = config.periods.filter((p) => p.id !== 'ht')
      act(() => store.dispatch({ type: 'update-config', config }))
      await user.click(redoButton())
      expect(store.getState().periodId).toBe('h1')
      expect(
        screen.getByText('Could not redo period change: it no longer applies'),
      ).toBeInTheDocument()
      expectNoRedo()
    })

    it('has nothing to redo while a subs-left change is pending', () => {
      vi.useFakeTimers()
      try {
        const { store } = setup()
        fireEvent.click(screen.getByRole('button', { name: 'Goal for Home' }))
        fireEvent.click(screen.getByRole('button', { name: 'Skip details' }))
        fireEvent.click(undoButton())
        expect(redoButton()).toHaveAccessibleName('Redo · Goal')
        const home = within(screen.getByRole('region', { name: 'Home team' }))
        fireEvent.click(
          home.getByRole('button', { name: 'Decrease subs left for Home' }),
        )
        expectNoRedo()
        fireEvent.keyDown(document.body, { key: 'y', ctrlKey: true })
        // The pending change was committed as the newest step instead.
        expect(store.getState().teams.home.score).toBe(0)
        expect(store.getState().subsRemaining.home).toBe(4)
      } finally {
        vi.useRealTimers()
      }
    })
  })

  describe('hotkeys', () => {
    it('Space toggles the clock', async () => {
      const { user } = setup()
      await user.keyboard(' ')
      expect(screen.getByText('Running')).toBeInTheDocument()
      await user.keyboard(' ')
      expect(screen.getByText('Paused')).toBeInTheDocument()
    })

    it('is ignored while typing in an input', async () => {
      const { store, user } = setup()
      await user.click(screen.getByRole('textbox', { name: 'Home team name' }))
      await user.keyboard(' ')
      expect(store.getState().clock.runningSince).toBeNull()
    })

    it('does not double-fire when a button has focus', async () => {
      const { store, user } = setup()
      primary().focus()
      await user.keyboard(' ')
      // The focused button handled the key itself: one start, not start+stop.
      expect(store.getState().clock.runningSince).not.toBeNull()
    })
  })

  describe('top bar', () => {
    it('reflects whether a board is connected', () => {
      setup(defaultMatchConfig(), true)
      expect(screen.getByText('Board connected')).toBeInTheDocument()
    })

    it('says so when no board is connected', () => {
      setup()
      expect(screen.getByText('No board connected')).toBeInTheDocument()
    })

    it('links to the scoreboard in a new window', () => {
      setup()
      const link = screen.getByRole('link', { name: 'Open scoreboard' })
      expect(link).toHaveAttribute('href', '/match/football/board')
      expect(link).toHaveAttribute('target', '_blank')
    })
  })
})

describe('FootballConsole card sheet', () => {
  const openCard = async (
    user: ReturnType<typeof userEvent.setup>,
    team: 'Home' | 'Visitor',
  ) => {
    await user.click(
      within(screen.getByRole('region', { name: `${team} team` })).getByRole(
        'button',
        { name: 'Card' },
      ),
    )
  }
  const giveYellow = async (
    user: ReturnType<typeof userEvent.setup>,
    n: string,
  ) => {
    await openCard(user, 'Home')
    for (const d of n) await user.click(screen.getByRole('button', { name: d }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
  }

  it('records a yellow card and returns focus to the Card button', async () => {
    const { store, user } = setup()
    await giveYellow(user, '7')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(store.getState().events).toMatchObject([
      { type: 'card', team: 'home', color: 'yellow', numbers: [7] },
    ])
    const home = screen.getByRole('region', { name: 'Home team' })
    expect(within(home).getByText('0′ Yellow card #7')).toBeInTheDocument()
    expect(within(home).getByRole('button', { name: 'Card' })).toHaveFocus()
  })

  it('turns a second yellow into a red with a toast', async () => {
    const { store, user } = setup()
    await giveYellow(user, '7')
    await giveYellow(user, '7')
    expect(store.getState().events.at(-1)).toMatchObject({
      color: 'red',
      secondYellow: true,
    })
    expect(
      screen.getByText('#7 · second yellow → red card'),
    ).toBeInTheDocument()
  })

  it('opening a card sheet closes an open goal sheet', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Goal for Home' }))
    await openCard(user, 'Visitor')
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByText('Card · Visitor')).toBeInTheDocument()
  })

  it('cancelling records nothing', async () => {
    const { store, user } = setup()
    await openCard(user, 'Visitor')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(store.getState().events).toEqual([])
  })

  describe('settings', () => {
    const open = async (user: ReturnType<typeof userEvent.setup>) =>
      user.click(screen.getByRole('button', { name: 'Settings' }))

    it('opens in place of the columns and Cancel brings them back', async () => {
      const { user } = setup()
      await open(user)
      expect(
        screen.getByRole('heading', { name: 'Match settings' }),
      ).toBeInTheDocument()
      expect(screen.queryByLabelText('Home score')).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(screen.getByLabelText('Home score')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Settings' })).toHaveFocus()
    })

    it('Save applies the config mid-match without touching the clock', async () => {
      const { user, store } = setup()
      await user.click(primary())
      const clock = store.getState().clock
      await open(user)
      await user.click(
        screen.getByRole('button', { name: 'More substitutions' }),
      )
      await user.click(screen.getByRole('button', { name: 'Save' }))
      expect(store.getState().config.substitutions.perPeriod).toBe(6)
      expect(store.getState().clock).toEqual(clock)
      expect(screen.getByLabelText('Home score')).toBeInTheDocument()
    })

    it('Cancel leaves the config alone', async () => {
      const { user, store } = setup()
      await open(user)
      await user.click(
        screen.getByRole('button', { name: 'More substitutions' }),
      )
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(store.getState().config).toEqual(defaultMatchConfig())
    })

    it('Space and Ctrl+Z do nothing to the match while it is open', async () => {
      const { user, store } = setup()
      await user.click(screen.getByRole('button', { name: 'Goal for Home' }))
      await user.click(screen.getByRole('button', { name: 'Skip details' }))
      await open(user)
      await user.keyboard('{Control>}z{/Control}')
      expect(store.getState().teams.home.score).toBe(1)
      screen.getByRole('heading', { name: 'Match settings' }).focus()
      await user.keyboard(' ')
      expect(store.getState().clock.runningSince).toBeNull()
    })
  })
})
