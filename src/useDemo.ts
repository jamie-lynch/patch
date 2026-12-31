import { useCallback, useEffect, useRef, useState } from 'react'
import type { SynthEngine } from './audio/engine'
import type { Demo, Stage } from './guide'
import { merge, type Patch } from './patch'

const GAP = 0.2
const DEFAULT_HOLD = 0.9
const MAJOR_CHORD = [0, 4, 7]

interface Options {
  engine: SynthEngine
  patch: Patch
  setPatch(patch: Patch): void
  setStage(stage: Stage): void
  noteOn(id: string, note: number): void
  noteOff(id: string): void
}

/** Plays examples by moving the real controls, so you see each change as you hear it. */
export function useDemo({ engine, patch, setPatch, setStage, noteOn, noteOff }: Options) {
  const running = useRef<{ timer: number; original: Patch | undefined } | null>(null)
  const [change, setChange] = useState<{ before: Patch; after: Patch } | null>(null)

  /** Stops the example where it is. Any control the user touches should win. */
  const stop = useCallback(() => {
    if (!running.current) return
    clearTimeout(running.current.timer)
    running.current = null
    for (const interval of MAJOR_CHORD) noteOff(`demo-${interval}`)
  }, [noteOff])

  useEffect(() => stop, [stop])

  const play = ({ steps, stages, hold = DEFAULT_HOLD, chord, restore }: Demo, note: number) => {
    // Interrupting an example that was going to restore the sound starts from that sound.
    const start = running.current?.original ?? patch
    stop()
    const demo = { timer: 0, original: restore ? start : undefined }
    running.current = demo
    const notes = chord ? MAJOR_CHORD : [0]
    const wait = (seconds: number, then: () => void) => {
      demo.timer = window.setTimeout(then, seconds * 1000)
    }
    const show = (next: Patch) => {
      // React updates the engine only after drawing, which is too late for the note below.
      engine.setPatch(next)
      setPatch(next)
    }

    const step = (index: number) => {
      const next = merge(start, steps[index]!)
      show(next)
      const stage = stages?.[index]
      if (stage) setStage(stage)
      if (!restore) setChange({ before: change?.after === start ? change.before : start, after: next })
      for (const interval of notes) noteOn(`demo-${interval}`, note + interval)
      wait(hold, () => {
        for (const interval of notes) noteOff(`demo-${interval}`)
        wait(GAP, () => {
          if (index + 1 < steps.length) return step(index + 1)
          running.current = null
          if (restore) show(start)
        })
      })
    }
    step(0)
  }

  // Once you've changed something yourself, undoing would throw that away.
  const undo = change?.after === patch ? () => { stop(); setPatch(change.before) } : undefined

  return { play, stop, undo }
}
