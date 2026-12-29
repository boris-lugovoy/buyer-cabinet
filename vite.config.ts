import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import reference from './src/data/invoice-reference.json'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// В статическом демо счёт выпущен для единственной пары файлов.
function matches(file: string, hash: string) {
  return existsSync(file) && createHash('sha256').update(readFileSync(file)).digest('hex') === hash
}
export default defineConfig({
  define: {
    __INVOICE_VERIFIED__:
      matches('src/data/order.json', reference.orderSha256) &&
      matches('public/materials/invoice-demo.pdf', reference.pdfSha256),
  },
  plugins: [react()],
  base: './',
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
  },
})
