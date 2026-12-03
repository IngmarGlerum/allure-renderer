import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// `base: './'` keeps all asset URLs relative, so the build can be hosted
// from any sub-path (GitHub Pages, an S3 bucket folder, ...).
export default defineConfig({
  base: './',
  plugins: [react()],
})
