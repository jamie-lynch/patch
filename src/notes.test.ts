import { describe, expect, it } from 'vitest'
import { clampOctave, firstNote, isSharp, KEY_CODES, midiToFrequency, noteName, qwertyLabel } from './notes'

describe('notes', () => {
  it('tunes to A4 = 440 Hz and doubles every octave', () => {
    expect(midiToFrequency(69)).toBe(440)
    expect(midiToFrequency(81)).toBeCloseTo(880)
    expect(midiToFrequency(60)).toBeCloseTo(261.63, 2)
  })

  it('names notes', () => {
    expect(noteName(firstNote(4))).toBe('C4')
    expect(noteName(61)).toBe('C♯4')
    expect(noteName(59)).toBe('B3')
  })

  it('keeps octaves in range', () => {
    expect(clampOctave(0)).toBe(1)
    expect(clampOctave(9)).toBe(6)
  })

  it('puts sharps on the upper letter row', () => {
    const sharps = KEY_CODES.filter((_, i) => isSharp(60 + i)).map(qwertyLabel)
    expect(sharps.join('')).toBe('WETYUOP')
  })
})
