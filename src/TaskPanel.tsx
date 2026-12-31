import { useEffect, useRef, type ReactNode } from 'react'

/** Matches the phone layout in style.css. */
const PHONE = '(max-width: 600px), (max-height: 500px)'

/** Scrolls the control a step is about into the gap between the instructions and the keys, if it isn't there already. */
function showControl(panel: HTMLElement) {
  const control = document.querySelector('.explained.current')
  // Where the instructions scroll with the page, showing the control could hide them.
  if (!control || getComputedStyle(panel).position !== 'sticky') return
  const { top, bottom } = control.getBoundingClientRect()
  const instructions = panel.getBoundingClientRect()
  if (matchMedia(PHONE).matches) {
    if (bottom > instructions.top) window.scrollBy(0, bottom - instructions.top + 12)
    return
  }
  const keys = document.querySelector('.docked')?.getBoundingClientRect().top ?? window.innerHeight
  if (top < instructions.bottom || bottom > keys) control.scrollIntoView({ block: 'center' })
}

/** Moves focus to a panel's heading when it opens, so keyboard and screen reader users land there. */
export function useFocusOnOpen() {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  return heading
}

/** Everything there is to choose from: all the lessons, or all the challenges. */
export function TaskList<T extends string>({ title, items, finished, onStart, onClose }: {
  title: string
  items: Record<T, { title: string; summary: string }>
  finished: readonly T[]
  onStart(id: T): void
  onClose(): void
}) {
  const heading = useFocusOnOpen()
  const ids = Object.keys(items) as T[]
  const next = ids.find((id) => !finished.includes(id))
  return (
    <section className="lessons" aria-labelledby="lessons-title">
      <h2 id="lessons-title" ref={heading} tabIndex={-1}>
        {title}
      </h2>
      <button type="button" onClick={onClose}>
        Close
      </button>
      <ol>
        {ids.map((id) => {
          const start = finished.includes(id) ? 'Do it again' : 'Start'
          return (
            <li key={id}>
              <h3>{items[id].title}</h3>
              <p>{items[id].summary}</p>
              <button type="button" className={id === next ? 'try' : ''} aria-label={`${start}: ${items[id].title}`} onClick={() => onStart(id)}>
                {start}
              </button>
              {finished.includes(id) && <span className="finished">Finished</span>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** The panel a lesson or challenge runs in. On phones it can fold down to just the task. */
export function TaskPanel({ className = '', name, place, position, leaveLabel, folded, setFolded, onLeave, children }: {
  className?: string
  name: string
  place: string
  /** Each new position brings the control it's about into view. */
  position: number
  leaveLabel: string
  folded: boolean
  setFolded(folded: boolean): void
  onLeave(): void
  children: ReactNode
}) {
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!panel.current) return
    if (matchMedia(PHONE).matches) panel.current.parentElement?.scrollIntoView()
    showControl(panel.current)
  }, [position])
  return (
    <section ref={panel} className={`lesson ${className} ${folded ? 'folded' : ''}`} aria-labelledby="lesson-title">
      <header>
        <p>
          {name} <span>{place}</span>
        </p>
        <button type="button" className="fold" aria-expanded={!folded} onClick={() => setFolded(!folded)}>
          {folded ? 'Read' : 'Hide'}
        </button>
        <button type="button" aria-label={leaveLabel} onClick={onLeave}>
          Leave
        </button>
      </header>
      {children}
    </section>
  )
}
