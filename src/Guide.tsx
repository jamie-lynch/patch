import { createContext, useContext, useState, type ReactNode } from 'react'
import { EXPLANATIONS, type Demo, type Explanation, type Topic } from './guide'

export const GuideContext = createContext<{ topic: Topic | undefined; setTopic(topic: Topic): void }>({ topic: 'start', setTopic() {} })

/** Wraps a control, so that using it brings up its explanation. */
export function Explained({ topic, children }: { topic: Topic; children: ReactNode }) {
  const guide = useContext(GuideContext)
  const show = () => guide.setTopic(topic)
  return (
    <div className={guide.topic === topic ? 'explained current' : 'explained'} onPointerDown={show} onFocus={show}>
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
