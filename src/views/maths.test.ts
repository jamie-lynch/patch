import { describe, expect, it } from 'vitest'
import { decibels, filterResponse, findTrigger, fit, waveShape } from './maths'

describe('waveShape', () => {
  const shape = (waveform: 'square' | 'sawtooth' | 'triangle') =>
    waveShape(waveform, { frequency: 200, cycles: 1, points: 101 })

  it('draws each waveform', () => {
    const square = shape('square')
    expect(square[25]).toBeCloseTo(1, 1)
    expect(square[75]).toBeCloseTo(-1, 1)
    const saw = shape('sawtooth')
    expect(saw[25]).toBeCloseTo(0.5, 1)
    expect(saw[75]).toBeCloseTo(-0.5, 1)
    const triangle = shape('triangle')
    expect(triangle[25]).toBeCloseTo(1, 1)
    expect(triangle[50]).toBeCloseTo(0, 5)
  })
})

describe('filterResponse', () => {
  it.each(['lowpass', 'highpass'] as const)('%s boosts the cutoff by the resonance', (type) => {
    expect(decibels(filterResponse({ type, cutoff: 1000, resonance: 9 }, 1000)(1000))).toBeCloseTo(9, 5)
  })
  it('bandpass leaves its centre alone', () => {
    const response = filterResponse({ type: 'bandpass', cutoff: 1000, resonance: 9 }, 1000)
    expect(decibels(response(1000))).toBeCloseTo(0, 5)
    expect(decibels(response(100))).toBeLessThan(-20)
  })
})

it('fit shrinks loud waves only', () => {
  expect(fit([0, 2, -4])).toEqual([0, 0.5, -1])
  expect(fit([0, 0.2])).toEqual([0, 0.2])
})

it('findTrigger finds the first upward crossing', () => {
  expect(findTrigger([1, -1, -0.5, 0.5, 1], 5)).toBe(3)
  expect(findTrigger([1, 1, 1], 3)).toBe(0)
})
