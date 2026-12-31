import { defineConfig, devices } from '@playwright/test'

/** The real production build, driven like a user would. */
const built = { baseURL: 'http://localhost:4173' }
/** The dev server, so tests can import audio modules and render them offline. */
const dev = { baseURL: 'http://localhost:5173' }

const engines = {
  chromium: { desktop: devices['Desktop Chrome'], phone: devices['Pixel 7'] },
  // Playwright can't emulate phones in Firefox.
  firefox: { desktop: devices['Desktop Firefox'], phone: undefined },
  webkit: { desktop: devices['Desktop Safari'], phone: devices['iPhone 15'] },
}

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  use: { actionTimeout: 5000 },
  projects: Object.entries(engines).flatMap(([name, { desktop, phone }]) => [
    { name: `${name}-app`, testMatch: ['app.spec.ts', 'accessibility.spec.ts'], use: { ...desktop, ...built } },
    { name: `${name}-audio`, testMatch: 'audio.spec.ts', use: { ...desktop, ...dev } },
    ...(phone ? [{ name: `${name}-phone`, testMatch: 'phone.spec.ts', use: { ...phone, ...built } }] : []),
  ]),
  webServer: [
    { command: 'npm run build && npm run preview -- --port 4173 --strictPort', port: 4173, reuseExistingServer: !process.env.CI },
    { command: 'npm run dev -- --port 5173 --strictPort', port: 5173, reuseExistingServer: !process.env.CI },
  ],
})
