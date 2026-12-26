import { copyFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const dist = path.resolve(__dirname, 'dist')

// A static host only knows the files it was given, so opening /pricing directly was a 404.
// The real fix is the rewrite rule described in README.md; this covers the fixed addresses without it.
const spaPages = (): Plugin => ({
  name: 'spa-pages',
  apply: 'build',
  closeBundle() {
    const pages = ['pricing', 'community', 'projects', 'loading', 'auth/sign-in', 'auth/sign-up', 'account/settings']
    for (const page of pages) {
      mkdirSync(path.join(dist, page), { recursive: true })
      copyFileSync(path.join(dist, 'index.html'), path.join(dist, page, 'index.html'))
    }
    copyFileSync(path.join(dist, 'index.html'), path.join(dist, '404.html'))
  },
})

export default defineConfig({
  plugins: [react(), tailwindcss(), spaPages()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  build: { chunkSizeWarningLimit: 900 },
})
