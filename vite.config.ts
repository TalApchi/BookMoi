import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' keeps every asset path relative, so the built site works from any folder or host.
export default defineConfig({
  base: './',
  plugins: [react()],
})
