import { createContext, useContext, useState, type ReactNode } from 'react'
import { EXPLANATIONS, type Demo, type Explanation, type Topic } from './guide'

export const GuideContext = createContext<{ topic: Topic | undefined; setTopic(topic: Topic): void }>({ topic: 'start', setTopic() {} })

/** The longest to wait, in milliseconds, for the click that follows a tap. */
const AFTER_TAP = 100

/** Wraps a control, so that using it brings up its explanation. */
export function Explained({ topic, children }: { topic: Topic; children: ReactNode }) {
  const guide = useContext(GuideContext)
  const show = () => guide.setTopic(topic)
  // On phones, showing this folds the panel above the piano, which can move the page. So
  // for touch it waits until the tap has landed, or the control would slip out from under it.
  const touch = () => {
    const events = new AbortController()
    const { signal } = events
    const landed = () => {
      if (signal.aborted) return
      events.abort()
      show()
    }
    // A drag may not end in a click, so there's a time limit on waiting for one.
    const lifted = () => setTimeout(landed, AFTER_TAP)
    window.addEventListener('click', landed, { signal })
    window.addEventListener('pointerup', lifted, { signal })
    window.addEventListener('pointercancel', lifted, { signal })
  }
  return (
    <div
      className={guide.topic === topic ? 'explained current' : 'explained'}
      onPointerDown={(e) => (e.pointerType === 'mouse' ? show() : touch())}
      // Touch and mouse focus things too, but those are handled above.
      onFocus={(e) => e.target.matches(':focus-visible') && show()}
    >
      {children}
    </div>
  )
}

export function Guide({ topic, onTry, undo, onFirstLesson }: {
  topic: Topic
  onTry(demo: Demo): void
  undo: (() => void) | undefined
  onFirstLesson(): void
}) {
  const explanation: Explanation = EXPLANATIONS[topic]
  // On phones the guide sits over the controls, so it folds to one line as soon as you
  // move to another control. Wider screens have room, so there it's always open.
  const [openFor, setOpenFor] = useState<Topic | null>(topic)
  const open = openFor === topic
  // Forget it once you've moved on, or it would unfold by itself when you came back.
  if (openFor && !open) setOpenFor(null)
  return (
    <section className={open ? 'guide' : 'guide closed'} aria-labelledby="guide-title">
      <h2 id="guide-title">{explanation.title}</h2>
      <button type="button" className="fold" aria-expanded={open} onClick={() => setOpenFor(open ? null : topic)}>
        {open ? 'Hide' : 'Explain'}
      </button>
      <div className="body">
        <p aria-live="polite">
          {explanation.what} <span className="listen">{explanation.listen}</span>
        </p>
        <div className="actions">
          <button type="button" className="try" onClick={() => onTry(explanation.tryThis)}>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2 1v10l9-5z" />
            </svg>
            {explanation.tryThis.label}
          </button>
          {topic === 'start' && (
            <button type="button" onClick={onFirstLesson}>
              Take the first lesson
            </button>
          )}
          {undo && (
            <button type="button" onClick={undo}>
              Undo
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
