import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  base: './',
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
})
