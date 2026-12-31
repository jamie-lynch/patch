import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Automated checks against the accessibility guidelines, such as contrast, names and roles. */
async function problems(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`).join('; ')}`)
}

for (const [size, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 800 }]] as const) {
  test(`meets the guidelines on ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    expect(await problems(page)).toEqual([])

    if (size === 'phone') await page.getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name: 'Filter' }).click()
    await page.getByRole('button', { name: 'Bypass Filter' }).click()
    await page.keyboard.down('a')
    expect(await problems(page), 'with a stage bypassed and a note playing').toEqual([])
    await page.keyboard.up('a')
    await page.getByRole('button', { name: 'Advanced' }).click()
    expect(await problems(page), 'with Advanced on').toEqual([])

    await page.getByRole('button', { name: 'Lessons' }).click()
    expect(await problems(page), 'with the lesson list open').toEqual([])
    await page.getByRole('button', { name: 'Start: What is' }).click()
    expect(await problems(page), 'in a lesson').toEqual([])
    await page.getByRole('button', { name: 'Leave lesson' }).click()
    await page.getByRole('button', { name: 'Challenges' }).click()
    await page.getByRole('button', { name: 'Start: Lights' }).click()
    await page.getByRole('button', { name: 'Check' }).click()
    await page.getByRole('button', { name: 'Hint' }).click()
    expect(await problems(page), 'in a challenge').toEqual([])
  })
}
