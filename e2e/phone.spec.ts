import { expect, test } from '@playwright/test'
import { listen, on, read } from './helpers'

test.beforeEach(async ({ page }) => {
  await listen(page)
  await page.goto('/')
  await expect(page.getByRole('group', { name: 'Piano keys' })).toBeVisible()
})

test('the very first tap makes a sound', async ({ page }) => {
  await page.getByRole('button', { name: 'C4', exact: true }).tap({ position: { x: 15, y: 110 } })
  await expect.poll(() => read(page, 'peak')).toBeGreaterThan(0.02)
  await expect(page.locator(on)).toHaveCount(0)
  await expect.poll(() => read(page, 'level')).toBeLessThan(0.001)
})

test('shows one stage at a time, with the piano always on screen', async ({ page }) => {
  const piano = page.getByRole('group', { name: 'Piano keys' })
  for (const [tab, panel] of [['Filter', 'Filter'], ['Amp', 'Amplifier'], ['Output', 'Output'], ['LFO', 'LFO'], ['Osc', 'Oscillator']] as const) {
    await page.getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name: tab }).tap()
    await expect(page.locator('.panel:visible')).toHaveCount(1)
    await expect(page.getByRole('region', { name: panel, exact: true })).toBeVisible()
    await expect(piano).toBeInViewport({ ratio: 0.95 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('the introduction walks through the stages', async ({ page }) => {
  await page.getByRole('button', { name: 'Hear it built up in stages' }).tap()
  for (const panel of ['Filter', 'Amplifier', 'LFO']) {
    await expect(page.getByRole('region', { name: panel, exact: true })).toBeVisible()
  }
})

test('the guide folds away', async ({ page }) => {
  const example = page.getByRole('button', { name: 'Hear it built up in stages' })
  await page.getByRole('button', { name: 'Hide' }).tap()
  await expect(example).toBeHidden()
  await page.getByRole('button', { name: 'Explain' }).tap()
  await expect(example).toBeVisible()
})

test('touching a control folds the guide out of the way', async ({ page }) => {
  await page.getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name: 'Filter' }).tap()
  await expect(page.getByRole('heading', { name: 'Cutoff' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close it step by step' })).toBeHidden()
  // Every control on the panel can now be reached without the guide covering it.
  await page.getByRole('group', { name: 'Filter type' }).getByRole('button', { name: 'High' }).tap()
  await page.getByRole('button', { name: 'Explain' }).tap()
  await expect(page.getByRole('button', { name: 'Compare all three' })).toBeVisible()
})

test('works on its side', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 })
  await expect(page.locator('.panel:visible')).toHaveCount(1)
  await expect(page.getByRole('group', { name: 'Piano keys' })).toBeInViewport({ ratio: 0.95 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('shares a link', async ({ page }) => {
  await page.evaluate(() => {
    const keep = (url: string) => void Object.assign(window, { shared: url })
    Object.defineProperty(navigator, 'share', { value: async ({ url }: ShareData) => keep(url!), configurable: true })
    navigator.clipboard.writeText = async (url) => keep(url)
  })
  await page.getByRole('button', { name: 'Share' }).tap()
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared?: string }).shared)).toContain('#v=1&wave=')
})

test('a lesson leaves room for the control it asks for', async ({ page }) => {
  await page.getByRole('button', { name: 'Take the first lesson' }).tap()
  await page.getByRole('button', { name: 'Skip' }).tap()
  await page.getByRole('button', { name: 'Hide' }).tap()
  const octave = page.getByRole('slider', { name: 'Octave' })
  const { width, height } = (await octave.boundingBox())!
  await octave.tap({ position: { x: width * 0.75, y: height / 2 } })
  await expect(octave).toHaveValue('3')
  await expect(page.getByText('Move Octave above 0')).toBeInViewport({ ratio: 1 })
  const [slider, lesson] = [(await octave.boundingBox())!, (await page.locator('.lesson').boundingBox())!]
  expect(slider.y + slider.height).toBeLessThanOrEqual(lesson.y + 1)
  await page.getByRole('button', { name: 'E4', exact: true }).tap({ position: { x: 20, y: 110 } })
  await expect(page.getByText('Done.')).toBeVisible()
})

test('the harmonics lesson shows the frequencies next to the waveforms', async ({ page }) => {
  await page.getByRole('button', { name: 'Lessons' }).tap()
  await page.getByRole('button', { name: 'Start: Why does a square' }).tap()
  await page.getByRole('button', { name: 'Skip' }).tap()
  await page.getByRole('button', { name: 'Saw', exact: true }).tap()
  await expect(page.getByRole('img', { name: 'Live strength of each frequency' })).toBeInViewport({ ratio: 1 })
  const skip = page.getByRole('button', { name: 'Skip' })
  expect(await skip.evaluate((b) => b.scrollWidth <= b.clientWidth)).toBe(true)
})

test('the LFO lesson shows the filter curve it talks about', async ({ page }) => {
  await page.getByRole('button', { name: 'Lessons' }).tap()
  await page.getByRole('button', { name: 'Start: Bringing it to life' }).tap()
  await page.getByRole('button', { name: 'Skip' }).tap()
  await page.getByRole('group', { name: 'LFO target' }).getByRole('button', { name: 'Filter' }).tap()
  await expect(page.getByRole('group', { name: 'LFO target' }).getByRole('button', { name: 'Filter' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('img', { name: /lets through/ })).toBeInViewport({ ratio: 1 })
})

test('folding the guide never makes a tap miss', async ({ page }) => {
  await page.getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name: 'LFO' }).tap()
  for (const name of ['Volume', 'Filter', 'Pitch']) {
    // At the very bottom, folding shortens the page and so moves everything on it.
    await page.getByRole('button', { name: 'Explain' }).tap()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const button = page.getByRole('group', { name: 'LFO target' }).getByRole('button', { name })
    await button.tap()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('slider', { name: 'Rate' }).tap()
    await expect(page.getByRole('heading', { name: 'LFO rate' })).toBeVisible()
  }
})

test('a challenge leaves room for the controls', async ({ page }) => {
  await page.getByRole('button', { name: 'Challenges' }).tap()
  await page.getByRole('button', { name: 'Start: Lights down' }).tap()
  await page.getByRole('button', { name: 'Hide' }).tap()
  const cutoff = page.getByRole('slider', { name: 'Cutoff' })
  const { width, height } = (await cutoff.boundingBox())!
  await cutoff.tap({ position: { x: width * 0.42, y: height / 2 } })
  for (const name of ['Mystery sound', 'Your sound', 'Check', 'Hint', 'Show me']) {
    const button = page.getByRole('button', { name })
    await expect(button).toBeInViewport({ ratio: 1 })
    expect(await button.evaluate((b) => b.scrollWidth <= b.clientWidth), name).toBe(true)
  }
  const [slider, panel] = [(await cutoff.boundingBox())!, (await page.locator('.lesson').boundingBox())!]
  expect(slider.y + slider.height).toBeLessThanOrEqual(panel.y + 1)
  await page.getByRole('button', { name: 'Check' }).tap()
  await expect(page.getByText('It’s a match!')).toBeVisible()
})

test('Advanced adds a tab, and never leaves the panel empty', async ({ page }) => {
  const tabs = page.getByRole('group', { name: 'Show', exact: true })
  await expect(tabs.getByRole('button')).toHaveCount(5)
  await page.getByRole('button', { name: 'Advanced' }).tap()
  await expect(tabs.getByRole('button', { name: 'Osc 2' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'Second oscillator' })).toBeVisible()
  for (const tab of await tabs.getByRole('button').all()) expect(await tab.evaluate((b) => b.scrollWidth <= b.clientWidth)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Advanced' }).tap()
  await expect(page.getByRole('region', { name: 'Oscillator', exact: true })).toBeVisible()
  await expect(page.locator('.panel:visible')).toHaveCount(1)
})

test('the filter envelope shares the filter\'s tab', async ({ page }) => {
  await page.getByRole('button', { name: 'Advanced' }).tap()
  await page.getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name: 'Filter' }).tap()
  const panel = page.getByRole('region', { name: 'Filter envelope' })
  await panel.getByRole('slider', { name: 'Release' }).tap()
  await expect(page.getByRole('heading', { name: 'Filter release' })).toBeVisible()
  await expect(page.locator('.panel:visible')).toHaveCount(2)
})

test('advanced lessons show the control they ask for', async ({ page }) => {
  await page.getByRole('button', { name: 'Lessons' }).tap()
  await page.getByRole('button', { name: 'Start: Make a plucky bass' }).tap()
  for (const control of ['Amount', 'Decay', 'Resonance', 'Sustain', 'Level']) {
    const marked = page.locator('.explained.current')
    await expect(marked).toContainText(control)
    const slider = marked.getByRole('slider')
    const [box, panel] = [(await slider.boundingBox())!, (await page.locator('.lesson').boundingBox())!]
    expect(box.y + box.height, control).toBeLessThanOrEqual(panel.y + 1)
    if (control === 'Amount') {
      const curve = page.locator('.beside').getByRole('img', { name: /lets through/ })
      await expect(curve).toBeInViewport({ ratio: 1 })
      const { y, height } = (await curve.boundingBox())!
      expect(y + height).toBeLessThanOrEqual(panel.y)
    }
    await page.getByRole('button', { name: 'Skip' }).tap()
  }
})
