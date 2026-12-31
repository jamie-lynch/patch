import { createContext, useContext, useState, type ReactNode } from 'react'
import { LESSONS, type Demo, type Lesson, type Topic } from './guide'

export const GuideContext = createContext<{ topic: Topic; setTopic(topic: Topic): void }>({ topic: 'start', setTopic() {} })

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

export function Guide({ topic, onTry, undo }: { topic: Topic; onTry(demo: Demo): void; undo: (() => void) | undefined }) {
  const lesson: Lesson = LESSONS[topic]
  // Only matters on phones, where the guide sits over the page and needs to get out of the way.
  const [open, setOpen] = useState(true)
  return (
    <section className={open ? 'guide' : 'guide closed'} aria-labelledby="guide-title">
      <h2 id="guide-title">{lesson.title}</h2>
      <button type="button" className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide' : 'Explain'}
      </button>
      <div className="body">
        <p>
          {lesson.what} <span className="listen">{lesson.listen}</span>
        </p>
        <div className="actions">
          <button type="button" className="try" onClick={() => onTry(lesson.tryThis)}>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2 1v10l9-5z" />
            </svg>
            {lesson.tryThis.label}
          </button>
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
