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
