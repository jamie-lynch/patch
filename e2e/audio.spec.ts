import { expect, test, type Page } from '@playwright/test'
import { DEFAULT_PATCH, merge, type Patch } from '../src/patch'
import { PRESET_NAMES, PRESETS } from '../src/presets'
import { decibels, filterResponse, mixShape, waveShape } from '../src/views/maths'

const RATE = 48000
const A4 = 69

/** A plain sine at full volume, with nothing shaping it. */
const PLAIN: Patch = {
  oscillator: { waveform: 'sine', octave: 0, fineTune: 0, width: 0.5 },
  filter: { type: 'lowpass', cutoff: 16000, resonance: 0 },
  filterEnvelope: DEFAULT_PATCH.filterEnvelope,
  envelope: { attack: 0.005, decay: 0.02, sustain: 1, release: 0.02 },
  lfo: { rate: 5, depth: 0, target: 'pitch' },
  volume: 1,
  bypass: { filter: false, amplifier: false, lfo: false },
  second: DEFAULT_PATCH.second,
  noise: 0,
  advanced: false,
}

interface Take {
  note?: number
  start?: number
  stop?: number
  length?: number
  /** Switch to another patch partway through the note. */
  change?: { at: number; patch: Patch }
}

/** Renders one note through the real audio code, without speakers or waiting. */
async function render(page: Page, patch: Patch, take: Take = {}) {
  await page.goto('/')
  return page.evaluate(
    async ({ patch, rate, note, start = 0, stop = 0.9, length = 1, change }) => {
      const path = '/src/audio/synth.ts'
      const { Synth } = (await import(/* @vite-ignore */ path)) as typeof import('../src/audio/synth')
      const ctx = new OfflineAudioContext(1, rate * length, rate)
      const synth = new Synth(ctx, ctx.destination, patch)
      const voice = synth.play(note, start)
      if (change) {
        // Settings change partway through, so everything after that has to wait for it too.
        void ctx.suspend(change.at).then(() => {
          synth.update(change.patch, ctx.currentTime)
          voice.update(change.patch, ctx.currentTime)
          voice.release(stop)
          return ctx.resume()
        })
      } else voice.release(stop)
      return Array.from((await ctx.startRendering()).getChannelData(0))
    },
    { patch, rate: RATE, note: A4, ...take },
  )
}

const between = (samples: number[], from: number, to: number) => samples.slice(from * RATE, to * RATE)
const peak = (samples: number[]) => samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0)
const biggestJump = (samples: number[]) =>
  samples.reduce((max, s, i) => Math.max(max, Math.abs(s - (samples[i - 1] ?? 0))), 0)

/** Average pitch, from the time between the first and last upward zero crossings. */
function pitch(samples: number[]) {
  const up = samples.flatMap((s, i) => (i > 0 && samples[i - 1]! < 0 && s >= 0 ? [i - s / (s - samples[i - 1]!)] : []))
  return ((up.length - 1) * RATE) / (up.at(-1)! - up[0]!)
}
/** Strength of one frequency in the sound. */
function strength(samples: number[], frequency: number) {
  let re = 0
  let im = 0
  samples.forEach((s, i) => {
    re += s * Math.cos((2 * Math.PI * frequency * i) / RATE)
    im += s * Math.sin((2 * Math.PI * frequency * i) / RATE)
  })
  return (2 * Math.hypot(re, im)) / samples.length
}

test('plays the right pitch at the right level', async ({ page }) => {
  const middle = between(await render(page, PLAIN), 0.2, 0.7)
  expect(pitch(middle)).toBeCloseTo(440, 0)
  expect(peak(middle)).toBeCloseTo(0.2, 2)
})

test('octave and fine tune move the pitch', async ({ page }) => {
  const patch = merge(PLAIN, { oscillator: { octave: -1, fineTune: 50 } })
  expect(pitch(between(await render(page, patch), 0.2, 0.7))).toBeCloseTo(220 * 2 ** (50 / 1200), 0)
})

test('each filter type removes the right frequencies', async ({ page }) => {
  const measure = async (filter: Patch['filter']) => {
    const patch: Patch = { ...PLAIN, oscillator: { ...PLAIN.oscillator, waveform: 'sawtooth' }, filter }
    const middle = between(await render(page, patch), 0.3, 0.8)
    return { low: strength(middle, 440), mid: strength(middle, 1760), high: strength(middle, 7040) }
  }
  const open = await measure(PLAIN.filter)
  const low = await measure({ type: 'lowpass', cutoff: 1000, resonance: 0 })
  expect(low.low / open.low).toBeGreaterThan(0.8)
  expect(low.high / open.high).toBeLessThan(0.05)

  const high = await measure({ type: 'highpass', cutoff: 5000, resonance: 0 })
  expect(high.low / open.low).toBeLessThan(0.05)
  expect(high.high / open.high).toBeGreaterThan(0.7)

  const band = await measure({ type: 'bandpass', cutoff: 1760, resonance: 12 })
  expect(band.mid / open.mid).toBeGreaterThan(0.8)
  expect(band.low / open.low).toBeLessThan(0.2)
  expect(band.high / open.high).toBeLessThan(0.2)

  const resonant = await measure({ type: 'lowpass', cutoff: 1760, resonance: 12 })
  expect(resonant.mid / open.mid).toBeCloseTo(4, 0) // 12 dB is about four times
})

// The oscillator and filter screens are calculated, so check they match what you hear.
for (const type of ['lowpass', 'highpass', 'bandpass'] as const) {
  test(`the ${type} screens match the real audio`, async ({ page }) => {
    const filter = { type, cutoff: 1500, resonance: 10 }
    const patch: Patch = { ...PLAIN, oscillator: { ...PLAIN.oscillator, waveform: 'sawtooth' }, filter }

    const probes = [50, 440, 1200, 1500, 3000, 12000]
    const actual = await page.goto('/').then(() =>
      page.evaluate(
        ({ probes, type, cutoff, q, rate }) => {
          const node = new BiquadFilterNode(new OfflineAudioContext(1, 1, rate), { type, frequency: cutoff, Q: q })
          const gain = new Float32Array(probes.length)
          node.getFrequencyResponse(new Float32Array(probes), gain, new Float32Array(probes.length))
          return Array.from(gain)
        },
        { probes, type, cutoff: filter.cutoff, q: type === 'bandpass' ? 10 ** (10 / 20) : 10, rate: RATE },
      ),
    )
    const response = filterResponse(filter, filter.cutoff)
    probes.forEach((f, i) => expect(decibels(response(f))).toBeCloseTo(20 * Math.log10(actual[i]!), 1))

    // After half a second A4 has done exactly 220 cycles, so both waves start together.
    const cycles = 4
    const points = Math.round((cycles * RATE) / 440) + 1
    const heard = between(await render(page, patch), 0.5, 0.6).slice(0, points)
    const drawn = waveShape('sawtooth', { frequency: 440, cycles: ((points - 1) * 440) / RATE, points, filter: response })
    const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0)
    expect(dot(heard, drawn) / Math.sqrt(dot(heard, heard) * dot(drawn, drawn))).toBeGreaterThan(0.99)
  })
}

test('two detuned oscillators drift apart, and the screens show it', async ({ page }) => {
  const patch = merge(PLAIN, { advanced: true, second: { waveform: 'sine', octave: 0, fineTune: 1200 * Math.log2(444 / 440), level: 1 } })
  // 440 and 444 Hz cancel out after an eighth of a second, and are back in step after a quarter.
  const samples = await render(page, patch)
  expect(peak(between(samples, 0.373, 0.377))).toBeLessThan(0.02)
  expect(peak(between(samples, 0.498, 0.502))).toBeCloseTo(0.2 * Math.SQRT2, 1)

  const mixed = merge(patch, { oscillator: { waveform: 'sawtooth' }, second: { waveform: 'square', octave: -1 } })
  const heard = between(await render(page, mixed), 0.3, 0.4)
  // The drawing starts at a whole cycle of the first oscillator: at 0.3 s that's its 132nd.
  const points = 4 * Math.round(RATE / 440) + 1
  const drawn = mixShape(mixed, { note: 440, cycles: ((points - 1) * 440) / RATE, points, elapsed: 0.3 + 1e-6 })
  const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0)
  const cut = heard.slice(0, points)
  expect(dot(cut, drawn) / Math.sqrt(dot(cut, cut) * dot(drawn, drawn))).toBeGreaterThan(0.98)
})

test('pulse width changes the harmonics, and the screens match', async ({ page }) => {
  const pulse = (width: number) => merge(PLAIN, { advanced: true, oscillator: { waveform: 'square', width }, bypass: { filter: true } })
  const middle = async (width: number) => between(await render(page, pulse(width)), 0.5, 0.9)
  const [even, near, quarter] = [await middle(0.5), await middle(0.4999), await middle(0.25)]
  // Moving off 50% swaps the browser's square for ours, which mustn't be heard.
  for (const f of [440, 1320, 2200]) expect(strength(near, f) / strength(even, f)).toBeCloseTo(1, 1)
  // An even square has no second harmonic. A quarter pulse does, but has no fourth.
  expect(strength(even, 880)).toBeLessThan(0.002)
  expect(strength(quarter, 880)).toBeGreaterThan(0.08)
  expect(strength(quarter, 1760)).toBeLessThan(0.002)

  const points = 4 * Math.round(RATE / 440) + 1
  const drawn = mixShape(pulse(0.25), { note: 440, cycles: ((points - 1) * 440) / RATE, points, elapsed: 0.5 })
  const heard = quarter.slice(0, points)
  const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0)
  expect(dot(heard, drawn) / Math.sqrt(dot(heard, heard) * dot(drawn, drawn))).toBeGreaterThan(0.98)
})

test('the filter envelope opens the filter, or closes it, for each note', async ({ page }) => {
  const patch = merge(PLAIN, {
    advanced: true,
    oscillator: { waveform: 'sawtooth' },
    filter: { cutoff: 1000 },
    filterEnvelope: { amount: 0.75, attack: 0.05, decay: 0.3, sustain: 0 },
  })
  const bright = async (p: Patch) => {
    const samples = await render(page, p)
    // Whole numbers of cycles, so the strong low harmonics don't leak into the measurement.
    return [between(samples, 0.04, 0.09), between(samples, 0.6, 0.8)].map((part) => strength(part, 4400)) as [number, number]
  }
  const [still] = await bright(merge(patch, { filterEnvelope: { amount: 0 } }))
  const [early, late] = await bright(patch)
  expect(early).toBeGreaterThan(late * 5)
  expect(late / still).toBeCloseTo(1, 0)
  const [closed, open] = await bright(merge(patch, { filter: { cutoff: 6000 }, filterEnvelope: { amount: -0.75 } }))
  expect(open).toBeGreaterThan(closed * 5)
  // Without the Advanced switch it does nothing.
  const [simple] = await bright({ ...patch, advanced: false })
  expect(simple / still).toBeCloseTo(1, 1)
})

test('noise has every frequency and no pitch', async ({ page }) => {
  const samples = between(await render(page, merge(PLAIN, { advanced: true, noise: 1, bypass: { filter: true } })), 0.1, 0.9)
  const power = (s: number[]) => s.reduce((sum, x) => sum + x * x, 0) / s.length
  expect(Math.sqrt(power(samples))).toBeCloseTo(0.2 / Math.sqrt(3), 2)
  expect(strength(samples, 440)).toBeLessThan(0.01)
  const dark = between(await render(page, merge(PLAIN, { advanced: true, noise: 1, filter: { cutoff: 500 } })), 0.1, 0.9)
  expect(power(dark)).toBeLessThan(power(samples) * 0.1)
})

test('the envelope rises, falls to sustain, holds and fades', async ({ page }) => {
  const patch = { ...PLAIN, envelope: { attack: 0.2, decay: 0.2, sustain: 0.5, release: 0.2 } }
  const samples = await render(page, patch, { stop: 0.7, length: 1.2 })
  expect(peak(between(samples, 0.095, 0.105))).toBeCloseTo(0.1, 1.5)
  expect(peak(between(samples, 0.195, 0.205))).toBeCloseTo(0.2, 1.5)
  expect(peak(between(samples, 0.5, 0.7))).toBeCloseTo(0.1, 2)
  expect(peak(between(samples, 0.9, 1.1))).toBeLessThan(0.002) // 1% of full level
  expect(peak(between(samples, 1.11, 1.2))).toBe(0)
})

test('the LFO bends pitch, volume or filter', async ({ page }) => {
  // At 1 Hz the LFO is up for the first half second and down for the second.
  const wobble = async (target: Patch['lfo']['target'], patch = PLAIN) => {
    const samples = await render(page, { ...patch, lfo: { rate: 1, depth: 1, target } }, { stop: 0.99 })
    return [between(samples, 0.2, 0.3), between(samples, 0.7, 0.8)] as const
  }
  const [sharp, flat] = await wobble('pitch')
  expect(1200 * Math.log2(pitch(sharp) / pitch(flat))).toBeGreaterThan(180)

  const [loud, quiet] = await wobble('volume')
  expect(peak(loud)).toBeCloseTo(0.2, 2)
  expect(peak(quiet)).toBeLessThan(0.02)

  const [open, closed] = await wobble('filter', { ...PLAIN, filter: { type: 'lowpass', cutoff: 440, resonance: 0 } })
  expect(peak(open)).toBeGreaterThan(peak(closed) * 5)
})

// A 440 Hz sine at this level moves at most 0.0116 per sample. A click is a far bigger jump.
const NO_CLICK = 0.013
const slow = { ...PLAIN, envelope: { attack: 0.3, decay: 0.5, sustain: 0.4, release: 0.1 } }
const TWO_SINES = merge(PLAIN, { advanced: true, second: { waveform: 'sine', fineTune: 0, level: 1 } })
const OPENING = merge(PLAIN, { advanced: true, filter: { cutoff: 440 }, filterEnvelope: { attack: 0.1, decay: 0.3, sustain: 0.5 } })
const cases: [string, Patch, Take][] = [
  ['held note', PLAIN, { stop: 0.50057 }],
  ['released mid-attack', slow, { stop: 0.15057 }],
  ['released mid-decay', slow, { stop: 0.40057 }],
  ['sustain changed mid-attack', slow, { change: { at: 0.1, patch: { ...slow, envelope: { ...slow.envelope, sustain: 1 } } } }],
  ['sustain changed mid-decay', slow, { change: { at: 0.4, patch: { ...slow, envelope: { ...slow.envelope, sustain: 0 } } } }],
  ['volume changed', PLAIN, { change: { at: 0.40057, patch: { ...PLAIN, volume: 0.2 } } }],
  ['LFO switched to volume', PLAIN, { change: { at: 0.4, patch: { ...PLAIN, lfo: { rate: 5, depth: 1, target: 'volume' } } } }],
  ['filter bypassed', merge(PLAIN, { filter: { cutoff: 440 } }), { change: { at: 0.4, patch: merge(PLAIN, { filter: { cutoff: 440 }, bypass: { filter: true } }) } }],
  ['second oscillator brought in', PLAIN, { change: { at: 0.40057, patch: TWO_SINES } }],
  ['second oscillator switched off', TWO_SINES, { change: { at: 0.40057, patch: { ...TWO_SINES, advanced: false } } }],
  ['filter envelope turned up', OPENING, { change: { at: 0.10057, patch: merge(OPENING, { filterEnvelope: { amount: 0.9 } }) } }],
  ['filter envelope switched on', { ...OPENING, advanced: false }, { change: { at: 0.40057, patch: merge(OPENING, { filterEnvelope: { amount: 0.5, sustain: 1 } }) } }],
  ['amplifier bypassed', slow, { change: { at: 0.6, patch: merge(slow, { bypass: { amplifier: true } }) } }],
]
for (const [name, patch, take] of cases) {
  test(`doesn't click: ${name}`, async ({ page, browserName }) => {
    test.skip(!!take.change && browserName === 'firefox', 'Firefox can\'t pause an offline render to change a setting')
    const samples = await render(page, patch, take)
    expect(peak(samples)).toBeGreaterThan(0.05)
    // Two sines in step make a taller wave, which is steeper by the same amount.
    const steeper = [patch, take.change?.patch].includes(TWO_SINES) ? Math.SQRT2 : 1
    // Opening the filter sweeps its gentle peak over the note, so there the wave does get steeper for a
    // moment. A click would still stand out as a sudden bend: a smooth wave's steps change very little.
    if (name.startsWith('filter envelope')) {
      const steps = samples.map((s, i) => s - (samples[i - 1] ?? 0))
      expect(biggestJump(steps)).toBeLessThan(0.002)
    } else expect(biggestJump(samples)).toBeLessThan(NO_CLICK * steeper)
  })
}

test('bypassing each stage takes away its effect', async ({ page }) => {
  const heavy = merge(PLAIN, {
    filter: { cutoff: 100 },
    envelope: { attack: 0.5, sustain: 0.1 },
    lfo: { depth: 1, target: 'volume', rate: 8 },
    bypass: { filter: true, amplifier: true, lfo: true },
  })
  const bypassed = between(await render(page, heavy), 0.1, 0.8)
  const plain = between(await render(page, merge(PLAIN, { bypass: { filter: true } })), 0.1, 0.8)
  expect(Math.max(...bypassed.map((s, i) => Math.abs(s - plain[i]!)))).toBeLessThan(0.001)
})

test('presets are about as loud as each other', async ({ page }) => {
  const loudness: Record<string, number> = {}
  for (const name of PRESET_NAMES) {
    const samples = await render(page, PRESETS[name], { note: 60, stop: 1.9, length: 2 })
    // The loudest moment, which is fair to short and long sounds alike.
    const windows = Array.from({ length: 38 }, (_, i) => between(samples, i * 0.05, i * 0.05 + 0.05))
    loudness[name] = 20 * Math.log10(Math.max(...windows.map((w) => Math.sqrt(w.reduce((sum, s) => sum + s * s, 0) / w.length))))
    expect(peak(samples), name).toBeLessThan(0.25)
  }
  const levels = Object.values(loudness)
  expect(Math.max(...levels) - Math.min(...levels), JSON.stringify(loudness)).toBeLessThan(6)
})

test('a full chord on the default patch leaves headroom', async ({ page }) => {
  const samples = await render(page, DEFAULT_PATCH, { note: 60 })
  expect(peak(samples) * 8).toBeLessThan(1)
})
