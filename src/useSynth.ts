import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SynthEngine } from './audio/engine'
import { clampOctave, firstNote, KEY_CODES, OCTAVE_DOWN, OCTAVE_UP } from './notes'
import type { Patch } from './patch'

/** Connects the engine to React and to the computer keyboard. */
export function useSynth(patch: Patch) {
  const [engine] = useState(() => new SynthEngine(patch))
  const [held, setHeld] = useState<ReadonlyMap<string, number>>(new Map())
  const [octave, setOctave] = useState(4)
  const octaveRef = useRef(octave)

  useEffect(() => engine.setPatch(patch), [engine, patch])

  const noteOn = useCallback(
    (id: string, note: number) => {
      engine.noteOn(id, note)
      setHeld((now) => new Map(now).set(id, note))
    },
    [engine],
  )

  const noteOff = useCallback(
    (id: string) => {
      engine.noteOff(id)
      setHeld((now) => {
        if (!now.has(id)) return now
        const next = new Map(now)
        next.delete(id)
        return next
      })
    },
    [engine],
  )

  const shiftOctave = useCallback((by: number) => {
    octaveRef.current = clampOctave(octaveRef.current + by)
    setOctave(octaveRef.current)
  }, [])

  // A layout effect, so the computer keys work from the moment the piano is visible.
  useLayoutEffect(() => {
    const down = new Set<string>()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof HTMLInputElement && event.target.type !== 'range') return
      if (event.code === OCTAVE_DOWN) shiftOctave(-1)
      if (event.code === OCTAVE_UP) shiftOctave(1)
      const index = (KEY_CODES as readonly string[]).indexOf(event.code)
      if (index < 0) return
      down.add(event.code)
      noteOn(event.code, firstNote(octaveRef.current) + index)
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (down.delete(event.code)) noteOff(event.code)
      // macOS never reports the release of keys held along with Command.
      if (event.key === 'Meta') releaseKeys()
    }
    // Once the window loses focus, key releases go elsewhere and notes would stick.
    const releaseKeys = () => {
      for (const code of down) noteOff(code)
      down.clear()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', releaseKeys)
    return () => {
      releaseKeys()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', releaseKeys)
    }
  }, [noteOn, noteOff, shiftOctave])

  return { engine, held, noteOn, noteOff, octave, shiftOctave }
}
