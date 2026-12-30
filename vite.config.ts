import { defineConfig } from 'vite'

export default defineConfig({
  root: 'golf',
  base: './',
  build: { outDir: '../dist', emptyOutDir: true },
})
