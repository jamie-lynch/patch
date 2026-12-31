/** Notes are MIDI numbers: 60 is middle C (C4) and each step is one semitone. */

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const SHARPS = new Set([1, 3, 6, 8, 10])

export const MIN_OCTAVE = 1
export const MAX_OCTAVE = 6

export const midiToFrequency = (note: number) => 440 * 2 ** ((note - 69) / 12)
export const noteName = (note: number) => `${NAMES[note % 12]}${Math.floor(note / 12) - 1}`
export const isSharp = (note: number) => SHARPS.has(note % 12)
export const firstNote = (octave: number) => 12 * (octave + 1)
export const clampOctave = (octave: number) => Math.min(MAX_OCTAVE, Math.max(MIN_OCTAVE, octave))

/**
 * Physical keys, one per semitone from C. These are positions (KeyboardEvent.code),
 * not letters, so the piano shape survives on AZERTY, QWERTZ and so on.
 */
export const KEY_CODES = [
  'KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY',
  'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon',
] as const

export const OCTAVE_DOWN = 'KeyZ'
export const OCTAVE_UP = 'KeyX'

export const qwertyLabel = (code: string) => (code === 'Semicolon' ? ';' : code.replace('Key', ''))
