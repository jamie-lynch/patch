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
