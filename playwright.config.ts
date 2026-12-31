import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  use: { ...devices['Desktop Chrome'] },
  projects: [
    // The real production build, driven like a user would.
    { name: 'app', testMatch: 'app.spec.ts', use: { baseURL: 'http://localhost:4173' } },
    // The dev server, so tests can import audio modules and render them offline.
    { name: 'audio', testMatch: 'audio.spec.ts', use: { baseURL: 'http://localhost:5173' } },
  ],
  webServer: [
    { command: 'npm run build && npm run preview -- --port 4173 --strictPort', port: 4173, reuseExistingServer: !process.env.CI },
    { command: 'npm run dev -- --port 5173 --strictPort', port: 5173, reuseExistingServer: !process.env.CI },
  ],
})
