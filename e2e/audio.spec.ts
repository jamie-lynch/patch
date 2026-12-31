import { expect, test, type Page } from '@playwright/test'
import type { Waveform } from '../src/patch'

/** Renders one voice through the real audio code, without speakers or waiting. */
async function render(page: Page, waveform: Waveform, frequency: number, stopAt: number) {
  await page.goto('/')
  const samples = await page.evaluate(
    async ({ waveform, frequency, stopAt }) => {
      const path = '/src/audio/voice.ts'
      const { startVoice } = (await import(/* @vite-ignore */ path)) as typeof import('../src/audio/voice')
      const ctx = new OfflineAudioContext(1, 48000, 48000)
      startVoice(ctx, ctx.destination, { waveform, frequency, time: 0.1 }).stop(stopAt)
      return Array.from((await ctx.startRendering()).getChannelData(0))
    },
    { waveform, frequency, stopAt },
  )
  return samples
}
const peak = (samples: number[]) => samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0)
const biggestJump = (samples: number[]) =>
  samples.reduce((max, s, i) => Math.max(max, Math.abs(s - (samples[i - 1] ?? 0))), 0)

test('plays the right pitch at the right level', async ({ page }) => {
  const samples = await render(page, 'sine', 440, 0.9)
  const middle = samples.slice(12000, 36000) // half a second
  const cycles = middle.filter((s, i) => i > 0 && middle[i - 1]! < 0 && s >= 0).length
  expect(Math.abs(cycles - 220)).toBeLessThanOrEqual(1)
  expect(peak(middle)).toBeCloseTo(0.2, 2)
})

test('is silent before the note and after its release', async ({ page }) => {
  const samples = await render(page, 'sawtooth', 220, 0.5)
  expect(peak(samples.slice(0, 4800))).toBe(0)
  expect(peak(samples.slice(0.54 * 48000))).toBe(0)
})

// A 440 Hz sine at this level moves at most 0.0115 per sample. A click is a far bigger jump.
for (const [name, stopAt] of [['held note', 0.50057], ['tap that ends mid-attack', 0.10257]] as const) {
  test(`doesn't click: ${name}`, async ({ page }) => {
    const samples = await render(page, 'sine', 440, stopAt)
    expect(peak(samples)).toBeGreaterThan(0.05)
    expect(biggestJump(samples)).toBeLessThan(0.013)
  })
}
