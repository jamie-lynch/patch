import type { Page } from '@playwright/test'

export const on = '.key.on'

export const screen = (page: Page, name: string | RegExp) => page.getByRole('img', { name }).locator('path').last()

/** Records the loudest moment the page sends to the speakers. */
export async function listen(page: Page) {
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
export const read = (page: Page, key: 'level' | 'peak') =>
  page.evaluate((k) => (window as unknown as Record<string, number>)[k] ?? 0, key)
