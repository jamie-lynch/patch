import { describe, expect, it } from 'vitest'
import { decibels, filterResponse, findTrigger, fit, noiseShape, waveShape } from './maths'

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

  it('draws a narrow pulse, centred on its average', () => {
    const pulse = waveShape('square', { frequency: 200, cycles: 1, points: 101, width: 0.2 })
    expect(pulse[10]).toBeCloseTo(1.6, 1)
    expect(pulse[60]).toBeCloseTo(-0.4, 1)
    // Nearly even has to look nearly the same as even, or the slider would jump.
    const near = waveShape('square', { frequency: 200, cycles: 1, points: 101, width: 0.4999 })
    shape('square').forEach((y, i) => expect(near[i]).toBeCloseTo(y, 1))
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

describe('noiseShape', () => {
  const power = (shape: number[]) => shape.reduce((sum, y) => sum + y * y, 0) / shape.length
  const noise = (seconds: number, filter?: ReturnType<typeof filterResponse>) =>
    [1, 2, 3, 4, 5, 6, 7, 8].reduce((sum, seed) => sum + power(noiseShape({ seconds, points: 241, seed, filter })) / 8, 0)

  it('is as strong as the real thing, whatever the length', () => {
    for (const seconds of [0.002, 0.008, 0.03]) expect(noise(seconds)).toBeCloseTo(1 / 3, 1)
  })
  it('gets quieter through a filter', () => {
    expect(noise(0.008, filterResponse({ type: 'lowpass', cutoff: 1000, resonance: 0 }, 1000))).toBeLessThan(0.05)
  })
  it('repeats for the same seed only', () => {
    const shape = (seed: number) => noiseShape({ seconds: 0.008, points: 51, seed })
    expect(shape(1)).toEqual(shape(1))
    expect(shape(1)).not.toEqual(shape(2))
  })
})
