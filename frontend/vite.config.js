import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    host: true // Escucha en todas las interfaces de red (LAN)
  },
  build: {
    minify: false
  }
})