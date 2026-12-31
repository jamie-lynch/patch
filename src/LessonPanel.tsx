import type { Demo } from './guide'
import { TaskPanel, useFocusOnOpen } from './TaskPanel'
import type { CurrentLesson } from './useLesson'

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
  const last = number === lesson.steps.length
  return (
    <TaskPanel
      name={lesson.title}
      place={`Step ${number} of ${lesson.steps.length}`}
      position={number}
      leaveLabel="Leave lesson"
      folded={folded}
      setFolded={setFolded}
      onLeave={onLeave}
    >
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
    </TaskPanel>
  )
}
