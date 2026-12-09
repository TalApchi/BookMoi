import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' keeps every asset path relative, so the built site works from any folder or host.
export default defineConfig({
  base: './',
  plugins: [react()],
  // During "npm run dev", send /api calls to the local server (npm start, port 8787).
  server: { proxy: { '/api': 'http://localhost:8787' } },
})
