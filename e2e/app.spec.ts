import { expect, test } from '@playwright/test'
import { listen, on, read, screen } from './helpers'

test.beforeEach(async ({ page }) => {
  await listen(page)
  await page.goto('/')
  await expect(page.getByRole('group', { name: 'Piano keys' })).toBeVisible()
})

test('plays while a computer key is held, then goes silent', async ({ page }) => {
  await page.keyboard.down('a')
  await expect(page.getByRole('button', { name: 'C4', exact: true })).toHaveClass(/on/)
  await expect.poll(() => read(page, 'level')).toBeGreaterThan(0.02)
  await page.keyboard.up('a')
  await expect(page.locator(on)).toHaveCount(0)
  await expect.poll(() => read(page, 'level')).toBeLessThan(0.001)
})

test('plays with the mouse, even when released off the key', async ({ page }) => {
  await page.getByRole('button', { name: 'E4', exact: true }).hover({ position: { x: 20, y: 100 } })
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
  await page.getByRole('button', { name: 'Advanced' }).click()
  await page.getByRole('group', { name: 'Waveform', exact: true }).getByRole('button', { name: 'Square' }).click()
  await expect(page.getByRole('slider', { name: 'Pulse width' })).toBeVisible()
  await page.keyboard.down('a')
  for (const slider of await page.getByRole('slider').all()) {
    for (const end of ['max', 'min']) await slider.fill((await slider.getAttribute(end))!)
  }
  for (const choice of await page.locator('.choice button:visible').all()) {
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
  }
  // Enough quick notes to push out the oldest ones still fading.
  await page.getByRole('slider', { name: 'Release' }).first().fill('200')
  for (let i = 0; i < 2; i++) for (const key of 'sdfghjkl') await page.keyboard.press(key)
  expect(errors).toEqual([])
})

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
  await expect.poll(() => value('Attack')).toBeGreaterThan(before.attack + 40)
  await drag('decay', 0, 25)
  await expect.poll(() => value('Sustain')).toBeLessThan(before.sustain - 15)
  await drag('release', -20, 0)
  await expect.poll(() => value('Release')).toBeLessThan(before.release - 40)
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

test('Tab reaches the piano once and arrow keys move along it', async ({ page }) => {
  const key = (name: string) => page.getByRole('button', { name, exact: true })
  await key('C4').focus()
  await page.keyboard.press('ArrowRight')
  await expect(key('C♯4')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.down('Enter')
  await expect(key('D4')).toHaveClass(/on/)
  await page.keyboard.up('Enter')
  await expect(page.locator('.key[tabindex="0"]')).toHaveCount(1)
})

const SHARED = '/#v=1&wave=square&octave=-1&tune=0&filter=highpass&cutoff=500&resonance=3&attack=0.01&decay=0.3&sustain=0.4&release=0.3&lfo=pitch&rate=5&depth=0'

test('a shared link recreates the sound', async ({ page, context }) => {
  await page.evaluate(() => {
    navigator.clipboard.writeText = async (text) => void Object.assign(window, { copied: text })
  })
  await page.getByRole('group', { name: 'Presets' }).getByRole('button', { name: 'Wobble' }).click()
  await page.getByRole('slider', { name: 'Cutoff' }).fill('77')
  await page.getByRole('button', { name: 'Share' }).click()
  await expect(page.getByRole('status')).toHaveText('Link to this sound copied')
  const link = await page.evaluate(() => (window as unknown as { copied: string }).copied)

  const friend = await context.newPage()
  await friend.goto(link)
  await expect(friend.getByRole('heading', { name: 'Someone shared this sound' })).toBeVisible()
  const values = (on: typeof page) => on.getByRole('slider').evaluateAll((all) => all.map((s) => (s as HTMLInputElement).value))
  expect(await values(friend)).toEqual(await values(page))
  await friend.getByRole('button', { name: 'Play it' }).click()
  await expect(friend.locator(on)).toHaveCount(1)
})

test('opening another link in the same tab keeps your volume', async ({ page }) => {
  await page.getByRole('slider', { name: 'Volume' }).fill('30')
  await page.goto(SHARED)
  await expect(page.getByRole('button', { name: 'Square' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('slider', { name: 'Sustain' })).toHaveValue('40')
  await expect(page.getByRole('slider', { name: 'Volume' })).toHaveValue('30')
})

test('offers the link to copy by hand if the browser refuses', async ({ page }) => {
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('refused'))
  })
  await page.getByRole('button', { name: 'Share' }).click()
  const link = page.getByRole('textbox', { name: 'Copy this link' })
  await expect(link).toHaveValue(/#v=1&wave=sawtooth/)
  await expect(link).toBeFocused()
  // Copying it with the keyboard mustn't play notes.
  await page.keyboard.press('a')
  await expect(page.locator(on)).toHaveCount(0)
})

test('the first lesson runs from start to finish', async ({ page }) => {
  const cutoff = page.getByRole('slider', { name: 'Cutoff' })
  await cutoff.fill('77')
  const own = await cutoff.inputValue()
  await page.getByRole('button', { name: 'Lessons' }).click()
  await page.getByRole('button', { name: 'Start: What is a sound wave?' }).click()
  await expect(page.getByRole('heading', { name: 'Sound is movement' })).toBeFocused()

  const play = async () => {
    await page.keyboard.down('d')
    await expect(page.getByText('Done.')).toBeVisible()
    await page.keyboard.up('d')
    await expect(page.getByText('Done.')).toBeVisible()
  }
  await play()
  await page.getByRole('button', { name: 'Next' }).click()

  // Playing without making the change isn't enough.
  await expect(page.getByRole('heading', { name: 'Faster waves sound higher' })).toBeVisible()
  await page.keyboard.press('d')
  await expect(page.getByText('Your turn.')).toBeVisible()
  await page.getByRole('slider', { name: 'Octave' }).fill('3')
  await play()
  await page.getByRole('button', { name: 'Next' }).click()

  // Each step starts from its own sound.
  await expect(page.getByRole('slider', { name: 'Octave' })).toHaveValue('2')
  await page.getByRole('slider', { name: 'Volume' }).fill('20')
  await play()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Triangle' }).click()
  await play()
  await page.getByRole('button', { name: 'Finish' }).click()

  await expect(page.getByText('Finished')).toBeVisible()
  await expect(cutoff).toHaveValue(own)
  await page.reload()
  await page.getByRole('button', { name: 'Lessons' }).click()
  await expect(page.getByText('Finished')).toHaveCount(1)
})

test('examples in a lesson don\'t complete its task', async ({ page }) => {
  await page.getByRole('button', { name: 'Lessons' }).click()
  await page.getByRole('button', { name: 'Start: Why does a square' }).click()
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Compare saw and square' }).click()
  await expect(page.getByRole('button', { name: 'Square', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator(on)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Saw', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Your turn.')).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('heading', { name: 'A saw is many sines at once' })).toBeVisible()
  await page.getByRole('button', { name: 'Leave lesson' }).click()
  await expect(page.getByRole('button', { name: 'Lessons' })).toBeFocused()
  await expect(page.getByRole('group', { name: 'Presets' }).getByRole('button', { name: 'Classic' })).toHaveAttribute('aria-pressed', 'true')
})

test('the bass lesson gives hints and lets you keep your sound', async ({ page }) => {
  await page.getByRole('button', { name: 'Lessons' }).click()
  await page.getByRole('button', { name: 'Start: Build a bass' }).click()
  await expect(page.locator('.explained.current')).toHaveCount(0)
  await page.getByRole('button', { name: 'Hint' }).click()
  await expect(page.getByText('goes down as far as -2')).toBeVisible()
  await expect(page.locator('.explained.current')).toContainText('Octave')

  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Skip' }).click()
  const resonance = page.getByRole('slider', { name: 'Resonance' })
  await resonance.fill('24')
  await page.keyboard.down('a')
  await expect(page.getByText('Done.')).toBeVisible()
  await page.keyboard.up('a')
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByText('Finished')).toBeVisible()
  await expect(resonance).toHaveValue('24')
  await expect(page.getByRole('slider', { name: 'Octave' })).toHaveValue('0')
})

test('a challenge can be matched by ear, check and hint', async ({ page }) => {
  const cutoff = page.getByRole('slider', { name: 'Cutoff' })
  await cutoff.fill('90')
  await page.getByRole('button', { name: 'Challenges' }).click()
  await page.getByRole('button', { name: 'Start: Lights down' }).click()
  await expect(page.getByRole('heading', { name: 'Lights down' })).toBeFocused()
  const start = await cutoff.inputValue()

  // The mystery sound is heard, and shown on the output screen, without moving the controls.
  await page.getByRole('button', { name: 'Mystery sound' }).click()
  await expect.poll(() => read(page, 'peak')).toBeGreaterThan(0.02)
  await expect(page.getByText('Play a key', { exact: true })).toBeHidden()
  await expect(page.locator(on)).toHaveCount(1)
  await expect(cutoff).toHaveValue(start)
  await expect(page.locator(on)).toHaveCount(0)
  await expect.poll(() => read(page, 'level')).toBeLessThan(0.001)

  await page.getByRole('button', { name: 'Check' }).click()
  await expect(page.getByText('% alike.')).toBeVisible()
  await page.getByRole('button', { name: 'Hint' }).click()
  await expect(page.getByText('Compare how bright')).toBeVisible()
  await expect(page.locator('.explained.current')).toHaveCount(0)
  await page.getByRole('button', { name: 'Hint' }).click()
  await expect(page.getByText('Cutoff is too high.')).toBeVisible()
  await expect(page.locator('.explained.current')).toContainText('Cutoff')

  await cutoff.fill('130')
  await page.getByRole('button', { name: 'Check' }).click()
  await expect(page.getByText('closer than last time')).toBeVisible()
  await cutoff.fill('82')
  await page.getByRole('button', { name: 'Check' }).click()
  await expect(page.getByText('It’s a match!')).toBeVisible()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByRole('heading', { name: 'Small and soft' })).toBeFocused()

  // Being shown the answer doesn't count as finding it.
  await page.getByRole('button', { name: 'Show me' }).click()
  await expect(page.getByRole('button', { name: 'Triangle' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Leave challenge' }).click()
  await expect(page.getByRole('button', { name: 'Challenges' })).toBeFocused()
  await expect(cutoff).toHaveValue('90')
  await page.reload()
  await page.getByRole('button', { name: 'Challenges' }).click()
  await expect(page.getByText('Finished')).toHaveCount(1)
})

test('playing a key stops the mystery sound', async ({ page }) => {
  await page.getByRole('button', { name: 'Challenges' }).click()
  await page.getByRole('button', { name: 'Start: No clues' }).click()
  const mystery = page.getByRole('button', { name: 'Mystery sound' })
  await mystery.click()
  await expect(mystery).toHaveClass('sounding')
  await page.keyboard.press('d')
  await expect(mystery).not.toHaveClass('sounding')
  await expect.poll(() => read(page, 'level')).toBeLessThan(0.001)
})

test('the Advanced switch adds a second oscillator and noise', async ({ page, context }) => {
  const advanced = page.getByRole('button', { name: 'Advanced' })
  const panel = page.getByRole('region', { name: 'Second oscillator' })
  await expect(panel).toBeHidden()
  await advanced.click()
  await expect(page.getByRole('heading', { name: 'More to mix' })).toBeVisible()

  const raw = screen(page, /oscillator's wave/)
  const mix = screen(page, /mixed together/)
  await expect(mix).toHaveAttribute('d', (await raw.getAttribute('d'))!)
  const level = panel.getByRole('slider', { name: 'Level' })
  await level.fill('80')
  await panel.getByRole('button', { name: 'Square' }).click()
  await panel.getByRole('slider', { name: 'Noise' }).fill('20')
  await expect(mix).not.toHaveAttribute('d', (await raw.getAttribute('d'))!)

  // Links carry the extra settings, and show the controls for them.
  await page.evaluate(() => {
    navigator.clipboard.writeText = async (text) => void Object.assign(window, { copied: text })
  })
  await page.getByRole('button', { name: 'Share' }).click()
  await expect(page.getByRole('status')).toHaveText('Link to this sound copied')
  const friend = await context.newPage()
  await friend.goto(await page.evaluate(() => (window as unknown as { copied: string }).copied))
  await expect(friend.getByRole('slider', { name: 'Level' })).toHaveValue('80')
  await expect(friend.getByRole('slider', { name: 'Noise' })).toHaveValue('20')
  await friend.close()

  // Lessons use the simple synth, then give the advanced one back.
  await page.getByRole('button', { name: 'Lessons' }).click()
  await page.getByRole('button', { name: 'Start: What is' }).click()
  await expect(panel).toBeHidden()
  await page.getByRole('button', { name: 'Leave lesson' }).click()
  await expect(level).toHaveValue('80')

  // Switching off hides and silences the extras, but remembers them.
  await advanced.click()
  await expect(panel).toBeHidden()
  await expect(page.getByRole('group', { name: 'Presets' }).getByRole('button', { name: 'Classic' })).toHaveAttribute('aria-pressed', 'true')
  await advanced.click()
  await expect(level).toHaveValue('80')
  await page.getByRole('group', { name: 'Presets' }).getByRole('button', { name: 'Organ' }).click()
  await expect(level).toHaveValue('0')
})

test('the filter envelope moves the filter curve with each note', async ({ page }) => {
  await page.getByRole('button', { name: 'Advanced' }).click()
  const panel = page.getByRole('region', { name: 'Filter envelope' })
  const curve = screen(page, /lets through/)
  await panel.getByRole('slider', { name: 'Sustain' }).fill('100')
  const resting = await curve.getAttribute('d')
  await panel.getByRole('slider', { name: 'Amount' }).click()
  await panel.getByRole('slider', { name: 'Amount' }).fill('150')
  await expect(page.getByRole('heading', { name: 'Filter envelope amount' })).toBeVisible()
  await expect(curve).toHaveAttribute('d', resting!)
  await page.keyboard.down('a')
  await expect(curve).not.toHaveAttribute('d', resting!)
  await expect(panel.locator('.now')).toBeVisible()
  await page.keyboard.up('a')
  await expect(curve).toHaveAttribute('d', resting!)

  // Its graph can be dragged too, without touching the amplifier's envelope.
  const amplifier = page.getByRole('region', { name: 'Amplifier' }).getByRole('slider', { name: 'Attack' })
  const before = await amplifier.inputValue()
  const handle = (await panel.locator('[data-handle=attack]').boundingBox())!
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + handle.width / 2 + 30, handle.y + handle.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect.poll(() => panel.getByRole('slider', { name: 'Attack' }).inputValue().then(Number)).toBeGreaterThan(40)
  await expect(amplifier).toHaveValue(before)
})

test('the keys and the output stay in view, unless you\'d rather they didn\'t', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const piano = page.getByRole('group', { name: 'Piano keys' })
  const monitor = page.locator('.monitor path').last()
  const output = page.getByRole('img', { name: 'Live shape of the sound' })
  await expect(output).toBeInViewport({ ratio: 1 })
  await expect(piano).toBeInViewport({ ratio: 0.95 })

  // Further down, the small screen takes over from the big one.
  await page.getByRole('button', { name: 'Advanced' }).click()
  await page.getByRole('slider', { name: 'Rate' }).focus()
  await page.mouse.wheel(0, 900)
  await expect(output).not.toBeInViewport()
  await expect(piano).toBeInViewport({ ratio: 0.95 })
  const resting = await monitor.getAttribute('d')
  await page.keyboard.down('a')
  await expect(monitor).toBeInViewport()
  await expect(monitor).not.toHaveAttribute('d', resting!)
  await page.keyboard.up('a')

  const keep = page.getByRole('button', { name: 'Keep keys in view' })
  await keep.click()
  await expect(keep).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'patch' })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(piano).not.toBeInViewport()
})

test('Advanced adds presets that use its controls', async ({ page }) => {
  const presets = page.getByRole('group', { name: 'Presets' })
  await expect(presets.getByRole('button')).toHaveCount(6)
  await page.getByRole('button', { name: 'Advanced' }).click()
  await presets.getByRole('button', { name: 'Clav' }).click()
  await expect(page.getByRole('slider', { name: 'Pulse width' })).toBeVisible()
  await expect(presets.getByRole('button', { name: 'Clav' })).toHaveAttribute('aria-pressed', 'true')
  await presets.getByRole('button', { name: 'Classic' }).click()
  await expect(page.getByRole('slider', { name: 'Amount' })).toHaveValue('100')
  await expect(presets.getByRole('button', { name: 'Classic' })).toHaveAttribute('aria-pressed', 'true')
})

test('an advanced lesson brings its own controls', async ({ page }) => {
  await page.getByRole('button', { name: 'Lessons' }).click()
  await page.getByRole('button', { name: 'Start: Make a plucky bass' }).click()
  const amount = page.getByRole('slider', { name: 'Amount' })
  await expect(page.locator('.explained.current')).toContainText('Amount')
  await amount.fill('160')
  await page.keyboard.down('a')
  await expect(page.getByText('Done.')).toBeVisible()
  await page.keyboard.up('a')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(amount).toHaveValue('160')
  // Leaving partway puts the simple synth back.
  await page.getByRole('button', { name: 'Leave lesson' }).click()
  await expect(amount).toBeHidden()
  await expect(page.getByRole('button', { name: 'Advanced' })).toHaveAttribute('aria-pressed', 'false')
})

for (const [width, height] of [[1280, 720], [1280, 600], [800, 520]] as const) test(`each step brings its control into view at ${width}x${height}`, async ({ page }) => {
  await page.setViewportSize({ width, height })
  for (const [name, controls] of [
    ['Why do two oscillators sound bigger?', ['Level', 'Detune', 'Detune', 'Octave', 'Square']],
    ['Make a plucky bass', ['Amount', 'Decay', 'Resonance', 'Sustain', 'Level']],
  ] as const) {
    await page.getByRole('button', { name: 'Lessons' }).click()
    await page.getByRole('button', { name: `Start: ${name}` }).click()
    for (const control of controls) {
      const marked = page.locator('.explained.current')
      await expect(marked).toContainText(control)
      const box = async (selector: string) => (await page.locator(selector).boundingBox())!
      const [it, lesson, dock] = [(await marked.boundingBox())!, await box('.lesson'), await box('.dock')]
      expect(it.y, control).toBeGreaterThanOrEqual(lesson.y + lesson.height)
      expect(it.y + it.height, control).toBeLessThanOrEqual(dock.y)
      if (control === 'Amount' && width > 900) await expect(page.locator('.beside').getByRole('img', { name: /lets through/ })).toBeInViewport({ ratio: 1 })
      await page.getByRole('button', { name: /^(Skip|Finish)$/ }).click()
    }
    const leave = page.getByRole('button', { name: 'Leave lesson' })
    if (await leave.isVisible()) await leave.click()
    else await page.getByRole('button', { name: 'Close' }).click()
  }
})
