import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { Link } from 'react-router'
import { boardRegistry, resolveLayout } from '../boards/registry'
import { Icon } from '../icons/Icon'
import { expandMore, openInNew } from '../icons/paths'
import { loadLayoutChoice, saveLayoutChoice } from './layoutPreference'
import styles from './ScoreboardMenu.module.css'

interface Props {
  sportId: string
  boardPath: string
  /** The console's header button class, so the segments match their peers. */
  buttonClassName: string
}

/**
 * The "Open scoreboard" action. A sport with several layouts gets a split
 * button: the main segment opens the chosen layout, the arrow lists the rest.
 * With one layout it is the plain link, exactly as before.
 */
export function ScoreboardMenu({
  sportId,
  boardPath,
  buttonClassName,
}: Props) {
  const layouts = useSyncExternalStore(boardRegistry.subscribe, () =>
    boardRegistry.layouts(sportId),
  )
  const [choice, setChoice] = useState(() => loadLayoutChoice(sportId))
  const chosen = resolveLayout(layouts, choice)

  const [open, setOpen] = useState(false)
  const group = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLUListElement>(null)
  const menuId = useId()

  // Close on a press elsewhere, or Escape, which also returns to the toggle.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!group.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      toggle.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  // Opening the menu puts the keyboard on its first item.
  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [open])

  if (!layouts || layouts.layouts.length <= 1 || !chosen) {
    return (
      <Link
        to={boardPath}
        target="_blank"
        rel="noopener"
        className={buttonClassName}
        aria-label="Open scoreboard"
        title="Open scoreboard"
      >
        <Icon path={openInNew} decorative />
      </Link>
    )
  }

  const hrefFor = (id: string) =>
    id === layouts.defaultId ? boardPath : `${boardPath}?layout=${id}`
  const choose = (id: string) => {
    setChoice(id)
    saveLayoutChoice(sportId, id)
  }
  const others = layouts.layouts.filter((layout) => layout.id !== chosen.id)

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLUListElement>) => {
    const items = Array.from(
      menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    )
    const index = items.indexOf(document.activeElement as HTMLElement)
    const focus = (next: number) => {
      event.preventDefault()
      items[next]?.focus()
    }
    if (event.key === 'ArrowDown') focus((index + 1) % items.length)
    else if (event.key === 'ArrowUp')
      focus((index - 1 + items.length) % items.length)
    else if (event.key === 'Home') focus(0)
    else if (event.key === 'End') focus(items.length - 1)
    else if (event.key === ' ') {
      // Links activate on Enter; in a menu, Space should too.
      const active = document.activeElement
      if (active instanceof HTMLAnchorElement) {
        event.preventDefault()
        active.click()
      }
    }
  }

  return (
    <div
      className={styles.group}
      ref={group}
      onBlur={(event) => {
        // Tabbing out of the split button closes the list.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOpen(false)
      }}
    >
      <Link
        to={hrefFor(chosen.id)}
        target="_blank"
        rel="noopener"
        className={buttonClassName}
        aria-label={`Open scoreboard · ${chosen.label}`}
        title={`Open scoreboard · ${chosen.label}`}
        onClick={() => setOpen(false)}
      >
        <Icon path={openInNew} decorative />
        <span className={styles.label}>{chosen.label}</span>
      </Link>
      <button
        type="button"
        ref={toggle}
        className={`${buttonClassName} ${styles.toggle}`}
        aria-label="Scoreboard layout"
        title="Scoreboard layout"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          event.preventDefault()
          setOpen(true)
        }}
      >
        <Icon path={expandMore} decorative />
      </button>
      {open && (
        <ul
          id={menuId}
          ref={menu}
          className={styles.menu}
          role="menu"
          aria-label="Other scoreboard layouts"
          onKeyDown={onMenuKeyDown}
        >
          {others.map((layout) => (
            <li key={layout.id} role="none">
              <a
                role="menuitem"
                tabIndex={-1}
                href={hrefFor(layout.id)}
                target="_blank"
                rel="noopener"
                className={styles.item}
                onClick={() => {
                  choose(layout.id)
                  setOpen(false)
                  toggle.current?.focus()
                }}
              >
                {layout.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
