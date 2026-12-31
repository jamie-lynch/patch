import { useState, type CSSProperties, type KeyboardEvent } from 'react'
import { firstNote, isSharp, KEY_CODES, noteName } from './notes'

interface Props {
  octave: number
  held: ReadonlyMap<string, number>
  noteOn(id: string, note: number): void
  noteOff(id: string): void
  label(code: string): string
}

export function Piano({ octave, held, noteOn, noteOff, label }: Props) {
  const sounding = new Set(held.values())
  let whites = 0
  // Tab reaches the piano once, then the arrow keys move along it.
  const [tabStop, setTabStop] = useState(0)
  const move = (e: KeyboardEvent<HTMLElement>) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!by) return
    e.preventDefault()
    const keys = [...e.currentTarget.querySelectorAll('button')].filter((key) => key.offsetParent)
    const next = Math.min(keys.length - 1, Math.max(0, tabStop + by))
    setTabStop(next)
    keys[next]?.focus()
  }

  return (
    <div className="piano" role="group" aria-label="Piano keys" onKeyDown={move} onContextMenu={(e) => e.preventDefault()}>
      {KEY_CODES.map((code, index) => {
        const note = firstNote(octave) + index
        const sharp = isSharp(note)
        const classes = ['key', sharp ? 'sharp' : 'natural', index > 12 && 'extra', sounding.has(note) && 'on']
        const release = (e: { pointerId: number }) => noteOff(`pointer-${e.pointerId}`)
        return (
          <button
            key={code}
            type="button"
            className={classes.filter(Boolean).join(' ')}
            style={{ '--at': sharp ? whites : whites++ } as CSSProperties}
            aria-label={noteName(note)}
            onFocus={() => setTabStop(index)}
            tabIndex={index === tabStop ? 0 : -1}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              // Keeps the release coming here even if the pointer slides off the key.
              e.currentTarget.setPointerCapture(e.pointerId)
              noteOn(`pointer-${e.pointerId}`, note)
            }}
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={release}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              if (!e.repeat) noteOn('focused', note)
            }}
            onKeyUp={(e) => {
              if (e.key === 'Enter' || e.key === ' ') noteOff('focused')
            }}
            onBlur={() => noteOff('focused')}
          >
            {label(code)}
          </button>
        )
      })}
    </div>
  )
}
