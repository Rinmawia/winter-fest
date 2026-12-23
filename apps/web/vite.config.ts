import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { pages } from './pages/plugin.ts'

// The browser only ever talks to one origin: /parties is proxied to the local
// worker here, and served by the same worker in production.
/** Set WF_API to run a second copy against another server. */
const api = process.env.WF_API ?? 'http://127.0.0.1:8790'

export default defineConfig({
  plugins: [react(), pages()],
  server: {
    port: 5180,
    strictPort: true,
    proxy: { '/parties': { target: api, ws: true }, '/api': api },
  },
  build: {
    chunkSizeWarningLimit: 1500,
    // The libraries rarely change, so on their own a new version of the fest does not download them again
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }, { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|zustand|@react-three|use-sync-external-store|its-fine|react-use-measure|suspend-react)[\\/]/ }] } } },
  },
})
