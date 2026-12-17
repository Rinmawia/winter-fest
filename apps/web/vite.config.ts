import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The browser only ever talks to one origin: /parties is proxied to the local
// worker here, and served by the same worker in production.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    strictPort: true,
    proxy: { '/parties': { target: 'http://127.0.0.1:8790', ws: true } },
  },
  build: { chunkSizeWarningLimit: 1500 },
})
