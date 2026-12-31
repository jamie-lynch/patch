import { useEffect, useState } from 'react'
import type { Stage } from './guide'
import { LESSON_IDS, LESSONS, startingSound, type Lesson, type LessonId } from './lessons'
import type { Patch } from './patch'
import { useFinished } from './useFinished'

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
  const [finished, finish] = useFinished('patch-lessons', LESSON_IDS)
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
        if (done) finish(progress.id)
        leave(!(lesson.keepsSound && done))
        return false
      },
    },
  }
}

export type CurrentLesson = NonNullable<ReturnType<typeof useLesson>['current']>
