import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { services } from './src/services.js'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))
const servicePageInputs = Object.fromEntries(
  services.map((service) => [
    `services/${service.slug}/index`,
    resolve(projectRoot, `services/${service.slug}/index.html`),
  ]),
)

export default defineConfig({
  base: '/portfolio/',
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        index: resolve(projectRoot, 'index.html'),
        ...servicePageInputs,
      },
    },
  },
})