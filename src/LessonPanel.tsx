import { useEffect, useRef } from 'react'
import type { Demo } from './guide'
import { LESSON_IDS, LESSONS, type LessonId } from './lessons'
import type { CurrentLesson } from './useLesson'

/** Matches the phone layout in style.css. */
const PHONE = '(max-width: 600px), (max-height: 500px)'

/** Moves focus to a panel's heading when it opens, so keyboard and screen reader users land there. */
function useFocusOnOpen() {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  return heading
}

export function LessonList({ finished, onStart, onClose }: {
  finished: LessonId[]
  onStart(id: LessonId): void
  onClose(): void
}) {
  const heading = useFocusOnOpen()
  const next = LESSON_IDS.find((id) => !finished.includes(id))
  return (
    <section className="lessons" aria-labelledby="lessons-title">
      <h2 id="lessons-title" ref={heading} tabIndex={-1}>
        Lessons
      </h2>
      <button type="button" onClick={onClose}>
        Close
      </button>
      <ol>
        {LESSON_IDS.map((id) => (
          <li key={id}>
            <h3>{LESSONS[id].title}</h3>
            <p>{LESSONS[id].summary}</p>
            <button
              type="button"
              className={id === next ? 'try' : ''}
              aria-label={`${finished.includes(id) ? 'Do it again' : 'Start'}: ${LESSONS[id].title}`}
              onClick={() => onStart(id)}
            >
              {finished.includes(id) ? 'Do it again' : 'Start'}
            </button>
            {finished.includes(id) && <span className="finished">Finished</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}

interface Props {
  current: CurrentLesson
  /** On phones, whether the text is folded away to show the controls. */
  folded: boolean
  setFolded(folded: boolean): void
  onTry(demo: Demo): void
  onNext(): void
  onBack(): void
  onLeave(): void
}

export function LessonPanel({ current, folded, setFolded, onTry, onNext, onBack, onLeave }: Props) {
  const heading = useFocusOnOpen()
  const { lesson, step, number, done, back, hint } = current
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    // Phones show each step from the top of its panel, wherever the last one was scrolled to.
    if (matchMedia(PHONE).matches) panel.current?.parentElement?.scrollIntoView()
  }, [number])
  const last = number === lesson.steps.length
  return (
    <section ref={panel} className={folded ? 'lesson folded' : 'lesson'} aria-labelledby="lesson-title">
      <header>
        <p>
          {lesson.title} <span>Step {number} of {lesson.steps.length}</span>
        </p>
        <button type="button" className="fold" aria-expanded={!folded} onClick={() => setFolded(!folded)}>
          {folded ? 'Read' : 'Hide'}
        </button>
        <button type="button" aria-label="Leave lesson" onClick={onLeave}>
          Leave
        </button>
      </header>
      <div className="reading">
        <h2 id="lesson-title" ref={heading} tabIndex={-1}>
          {step.title}
        </h2>
        <p aria-live="polite">{step.text}</p>
        {step.example && (
          <button type="button" onClick={() => onTry(step.example!)}>
            {step.example.label}
          </button>
        )}
      </div>
      <div className={done ? 'task done' : 'task'}>
        <p aria-live="polite">
          <strong>{done ? 'Done.' : 'Your turn.'}</strong> {done ? step.result : step.task.text}
          {hint?.shown && <span className="hint">{step.task.hint?.text}</span>}
        </p>
        <div className="actions">
          {back && (
            <button type="button" onClick={onBack}>
              Back
            </button>
          )}
          {hint && !hint.shown && (
            <button type="button" onClick={hint.show}>
              Hint
            </button>
          )}
          <button type="button" className={done ? 'try' : ''} onClick={onNext}>
            {done ? (last ? 'Finish' : 'Next') : 'Skip'}
          </button>
        </div>
      </div>
    </section>
  )
}
