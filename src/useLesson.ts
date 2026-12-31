import { useEffect, useState } from 'react'
import type { Stage } from './guide'
import { LESSONS, startingSound, type Lesson, type LessonId } from './lessons'
import type { Patch } from './patch'

const STORE = 'patch-lessons'

/** Progress is kept in this browser only. It's a nicety, so failing to save is fine. */
function loadFinished(): LessonId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id): id is LessonId => typeof id === 'string' && id in LESSONS) : []
  } catch {
    return []
  }
}

interface Progress {
  id: LessonId
  step: number
  done: boolean
  hinted: boolean
  /** The sound when this step began. */
  atStart: Patch
  /** The learner's own sound, to give back afterwards. */
  before: Patch
}

interface Options {
  patch: Patch
  setPatch(patch: Patch): void
  setStage(stage: Stage): void
  /** Whether the learner, not an example, is holding a key. */
  playing: boolean
}

export function useLesson({ patch, setPatch, setStage, playing }: Options) {
  const [progress, setProgress] = useState<Progress | null>(null)
  const [finished, setFinished] = useState(loadFinished)
  const lesson: Lesson | undefined = progress ? LESSONS[progress.id] : undefined
  const step = progress && lesson?.steps[progress.step]

  const done = !!step && (progress.done || (playing && step.task.done(patch, progress.atStart)))
  useEffect(() => {
    // Remembers it, so letting go of the key or changing something else doesn't undo it.
    if (done) setProgress((now) => now && { ...now, done: true })
  }, [done])

  const enter = (id: LessonId, index: number, before: Patch) => {
    const next = (LESSONS[id] as Lesson).steps[index]!
    const atStart = startingSound(next, patch)
    setPatch(atStart)
    setStage(next.stage)
    setProgress({ id, step: index, done: false, hinted: false, atStart, before })
  }

  /** Ends the lesson. The learner gets their own sound back, unless something else replaced it. */
  const leave = (restore = true) => {
    if (progress && restore) setPatch(progress.before)
    setProgress(null)
  }

  return {
    finished,
    leave,
    start: (id: LessonId) => enter(id, 0, patch),
    current: progress && lesson && step && {
      lesson,
      step,
      number: progress.step + 1,
      done,
      hint: step.task.hint && !done ? { shown: progress.hinted, show: () => setProgress({ ...progress, hinted: true }) } : undefined,
      /** The control to mark: the one the task names, or the one a hint gives away. */
      control: step.task.control ?? (progress.hinted ? step.task.hint?.control : undefined),
      back: progress.step > 0 ? () => enter(progress.id, progress.step - 1, progress.before) : undefined,
      /** Goes to the next step, and returns false if there isn't one. */
      next() {
        if (progress.step + 1 < lesson.steps.length) {
          enter(progress.id, progress.step + 1, progress.before)
          return true
        }
        if (done && !finished.includes(progress.id)) {
          const all = [...finished, progress.id]
          setFinished(all)
          try {
            localStorage.setItem(STORE, JSON.stringify(all))
          } catch {
            // Private browsing or full storage: they just won't see the tick next time.
          }
        }
        leave(!(lesson.keepsSound && done))
        return false
      },
    },
  }
}

export type CurrentLesson = NonNullable<ReturnType<typeof useLesson>['current']>
