import { devices, expect, test, type Page } from '@playwright/test'

/** Records the loudest moment the page sends to the speakers. */
async function listen(page: Page) {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect as (...args: unknown[]) => unknown
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (args[0] instanceof AudioDestinationNode) {
        const tap = new AnalyserNode(this.context, { fftSize: 2048 })
        connect.call(this, tap)
        const samples = new Float32Array(2048)
        setInterval(() => {
          tap.getFloatTimeDomainData(samples)
          const level = Math.max(...samples.map(Math.abs))
          Object.assign(window, { level, peak: Math.max(level, (window as { peak?: number }).peak ?? 0) })
        }, 10)
      }
      return connect.apply(this, args)
    } as typeof AudioNode.prototype.connect
  })
}
const read = (page: Page, key: 'level' | 'peak') =>
  page.evaluate((k) => (window as unknown as Record<string, number>)[k] ?? 0, key)

test.beforeEach(async ({ page }) => {
  await listen(page)
  await page.goto('/')
  await expect(page.getByRole('group', { name: 'Piano keys' })).toBeVisible()
})

const on = '.key.on'

test('plays while a computer key is held, then goes silent', async ({ page }) => {
  await page.keyboard.down('a')
  await expect(page.getByRole('button', { name: 'C4', exact: true })).toHaveClass(/on/)
  await expect.poll(() => read(page, 'level')).toBeGreaterThan(0.02)
  await page.keyboard.up('a')
  await expect(page.locator(on)).toHaveCount(0)
  await expect.poll(() => read(page, 'level')).toBeLessThan(0.001)
})

test('plays with the mouse, even when released off the key', async ({ page }) => {
  await page.getByRole('button', { name: 'E4', exact: true }).hover({ position: { x: 20, y: 160 } })
  await page.mouse.down()
  await expect.poll(() => read(page, 'level')).toBeGreaterThan(0.02)
  await page.mouse.move(5, 5)
  await page.mouse.up()
  await expect(page.locator(on)).toHaveCount(0)
  await expect.poll(() => read(page, 'level')).toBeLessThan(0.001)
})

test('releases held notes when the window loses focus', async ({ page }) => {
  await page.keyboard.down('a')
  await page.keyboard.down('d')
  await expect(page.locator(on)).toHaveCount(2)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.locator(on)).toHaveCount(0)
  await expect.poll(() => read(page, 'level')).toBeLessThan(0.001)
})

test('changing octave with a key held leaves nothing stuck', async ({ page }) => {
  await page.keyboard.down('a')
  await page.keyboard.press('x')
  await expect(page.getByText('Lowest key: C5')).toBeVisible()
  await page.keyboard.up('a')
  await expect.poll(() => read(page, 'level')).toBeLessThan(0.001)
})

test('changes waveform and volume', async ({ page }) => {
  await page.getByRole('button', { name: 'Square' }).click()
  await expect(page.getByRole('button', { name: 'Square' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('slider', { name: 'Volume' }).fill('0')
  await page.keyboard.down('a')
  await page.waitForTimeout(200)
  expect(await read(page, 'peak')).toBeLessThan(0.001)
})

test('settings change a note while it is held', async ({ page }) => {
  await page.getByRole('slider', { name: 'Depth' }).fill('0')
  await page.keyboard.down('a')
  await expect.poll(() => read(page, 'level')).toBeGreaterThan(0.02)
  await page.getByRole('slider', { name: 'Sustain' }).fill('0')
  await expect.poll(() => read(page, 'level')).toBeLessThan(0.001)
  await page.getByRole('slider', { name: 'Sustain' }).fill('100')
  await expect.poll(() => read(page, 'level')).toBeGreaterThan(0.02)
})

test('every control works without errors while playing', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.keyboard.down('a')
  for (const slider of await page.getByRole('slider').all()) {
    for (const end of ['max', 'min']) await slider.fill((await slider.getAttribute(end))!)
  }
  for (const choice of await page.locator('.choice button').all()) {
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
  }
  // Enough quick notes to push out the oldest ones still fading.
  await page.getByRole('slider', { name: 'Release' }).fill('200')
  for (let i = 0; i < 2; i++) for (const key of 'sdfghjkl') await page.keyboard.press(key)
  expect(errors).toEqual([])
})

const screen = (page: Page, name: string | RegExp) => page.getByRole('img', { name }).locator('path').last()

test('screens follow the sound, then come to rest', async ({ page }) => {
  await page.getByRole('slider', { name: 'Release' }).fill('0')
  const live = screen(page, 'Live shape of the sound')
  const resting = await live.getAttribute('d')
  await expect(page.getByText('Play a key', { exact: true })).toBeVisible()

  await page.keyboard.down('a')
  await expect(page.getByText('Play a key', { exact: true })).toBeHidden()
  await expect(page.locator('.screen .now').first()).toBeVisible()
  await expect(live).not.toHaveAttribute('d', resting!)
  await expect(screen(page, 'Live strength of each frequency')).toHaveAttribute('d', /L/)
  await page.keyboard.up('a')
  await expect(live).toHaveAttribute('d', resting!)
})

test('the filter curve follows the LFO', async ({ page }) => {
  const curve = screen(page, /lets through/)
  const resting = await curve.getAttribute('d')
  await page.getByRole('group', { name: 'LFO target' }).getByRole('button', { name: 'Filter' }).click()
  await page.getByRole('slider', { name: 'Depth' }).fill('100')
  await expect(curve).toHaveAttribute('d', resting!)
  await page.keyboard.down('a')
  await expect(curve).not.toHaveAttribute('d', resting!)
  const moved = await curve.getAttribute('d')
  await expect(curve).not.toHaveAttribute('d', moved!)
  await page.keyboard.up('a')
  await expect(curve).toHaveAttribute('d', resting!)
})

test('changing a setting redraws the wave without playing', async ({ page }) => {
  const raw = screen(page, /oscillator's wave/)
  const filtered = screen(page, /after the filter/)
  const before = [await raw.getAttribute('d'), await filtered.getAttribute('d')]
  await page.getByRole('slider', { name: 'Cutoff' }).fill('60')
  await expect(filtered).not.toHaveAttribute('d', before[1]!)
  await expect(raw).toHaveAttribute('d', before[0]!)
})

test('dragging the envelope moves its sliders', async ({ page }) => {
  const value = (name: string) => page.getByRole('slider', { name }).inputValue().then(Number)
  const before = { attack: await value('Attack'), sustain: await value('Sustain'), release: await value('Release') }
  const drag = async (handle: string, dx: number, dy: number) => {
    const box = (await page.locator(`[data-handle=${handle}]`).boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 4 })
    await page.mouse.up()
  }
  await drag('attack', 25, 0)
  expect(await value('Attack')).toBeGreaterThan(before.attack + 40)
  await drag('decay', 0, 25)
  expect(await value('Sustain')).toBeLessThan(before.sustain - 15)
  await drag('release', -20, 0)
  expect(await value('Release')).toBeLessThan(before.release - 40)
})

test('explains the control you use, and its example can be undone', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'How a synth works' })).toBeVisible()
  const attack = page.getByRole('slider', { name: 'Attack' })
  const before = await attack.inputValue()
  await attack.focus()
  await expect(page.getByRole('heading', { name: 'Attack' })).toBeVisible()

  await page.getByRole('button', { name: 'Fade the note in' }).click()
  await expect(page.locator(on)).toHaveCount(1)
  await expect(attack).not.toHaveValue(before)
  await expect.poll(() => read(page, 'level')).toBeGreaterThan(0.01)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(attack).toHaveValue(before)
  await expect(page.locator(on)).toHaveCount(0)
})

test('comparing waveforms ends with the one you had', async ({ page }) => {
  const wave = (name: string) => page.getByRole('group', { name: 'Waveform' }).getByRole('button', { name })
  await wave('Square').click()
  await page.getByRole('button', { name: 'Hear all four' }).click()
  await expect(wave('Sine')).toHaveAttribute('aria-pressed', 'true')
  await expect(wave('Saw')).toHaveAttribute('aria-pressed', 'true')
  // Starting again partway through must not lose track of the original.
  await page.getByRole('button', { name: 'Hear all four' }).click()
  await expect(wave('Triangle')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator(on)).toHaveCount(0, { timeout: 8000 })
  await page.waitForTimeout(4000)
  await expect(wave('Square')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator(on)).toHaveCount(0)
})

test('touching a control stops the example', async ({ page }) => {
  await page.getByRole('button', { name: 'Hear it built up in stages' }).click()
  await expect(page.locator(on)).toHaveCount(1)
  await page.getByRole('slider', { name: 'Cutoff' }).fill('50')
  await expect(page.locator(on)).toHaveCount(0)
  await page.waitForTimeout(1800)
  await expect(page.locator(on)).toHaveCount(0)
  await expect(page.getByRole('slider', { name: 'Cutoff' })).toHaveValue('50')
})

test('presets load, play and keep your volume', async ({ page }) => {
  const presets = page.getByRole('group', { name: 'Presets' })
  await expect(presets.getByRole('button', { name: 'Classic' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('slider', { name: 'Volume' }).fill('40')
  await presets.getByRole('button', { name: 'Pluck' }).click()
  await expect(page.locator(on)).toHaveCount(1)
  await expect(presets.getByRole('button', { name: 'Pluck' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('slider', { name: 'Sustain' })).toHaveValue('0')
  await expect(page.getByRole('slider', { name: 'Volume' })).toHaveValue('40')
  await page.getByRole('slider', { name: 'Sustain' }).fill('50')
  await expect(presets.locator('[aria-pressed=true]')).toHaveCount(0)
})

test('bypassing the filter shows the raw wave', async ({ page }) => {
  const raw = await screen(page, /oscillator's wave/).getAttribute('d')
  const filtered = screen(page, /after the filter/)
  await expect(filtered).not.toHaveAttribute('d', raw!)
  await page.getByRole('button', { name: 'Bypass Filter' }).click()
  await expect(filtered).toHaveAttribute('d', raw!)
})

test('plays from a focused key with Enter', async ({ page }) => {
  await page.getByRole('button', { name: 'G4', exact: true }).focus()
  await page.keyboard.down('Enter')
  await expect(page.locator(on)).toHaveCount(1)
  await page.keyboard.up('Enter')
  await expect(page.locator(on)).toHaveCount(0)
})

test.describe('phone', () => {
  const { defaultBrowserType: _, ...phone } = devices['Pixel 7']
  test.use(phone)

  test('the very first tap makes a sound', async ({ page }) => {
    await page.getByRole('button', { name: 'C4', exact: true }).tap({ position: { x: 15, y: 110 } })
    await expect.poll(() => read(page, 'peak')).toBeGreaterThan(0.02)
    await expect(page.locator(on)).toHaveCount(0)
    await expect.poll(() => read(page, 'level')).toBeLessThan(0.001)
  })

  test('fits the screen', async ({ page }) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
})
