import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import stripPhotoMetadata from './scripts/strip-photo-metadata.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), stripPhotoMetadata()],
  base: './',
})

