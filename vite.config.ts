import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative URLs work both at jamie-lynch.github.io/patch/ and at the root of the subdomain.
  base: './',
  plugins: [react()],
  test: { include: ['src/**/*.test.ts'] },
})
