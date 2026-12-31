import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Readings, SynthEngine } from '../audio/engine'
import type { Patch } from '../patch'

export interface ViewProps {
  engine: SynthEngine
  patch: Patch
  /** Whether any key is held. */
  playing: boolean
}

export const WIDTH = 240

/** Milliseconds between frames for people who ask their system for less motion. */
const CALM_FRAME = 400

/**
 * Calls `draw` whenever the settings change, and on every frame while there's sound.
 * It changes the SVG directly, because rendering React 60 times a second is wasteful.
 */
export function useLive({ engine, playing }: ViewProps, draw: (readings: Readings) => void) {
  const latest = useRef(draw)
  useLayoutEffect(() => {
    latest.current = draw
    draw(engine.readings())
  })

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    let last = -Infinity
    let request = 0
    const frame = (now: number) => {
      const done = !engine.sounding
      if (done || !calm.matches || now - last > CALM_FRAME) {
        last = now
        latest.current(engine.readings())
      }
      if (!done) request = requestAnimationFrame(frame)
    }
    request = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(request)
    // Letting go of the last key restarts this too, and it then runs until the sound has faded.
  }, [engine, playing])
}

/** SVG path data through evenly spaced heights. */
export const path = (ys: readonly number[], width = WIDTH) =>
  'M' + ys.map((y, i) => `${((i * width) / (ys.length - 1)).toFixed(1)} ${y.toFixed(1)}`).join('L')

export function Screen({ caption, label, height, children }: {
  caption: string
  label: string
  height: number
  children: ReactNode
}) {
  return (
    <figure className="screen">
      <svg viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={label}>
        {children}
      </svg>
      <figcaption>{caption}</figcaption>
    </figure>
  )
}
