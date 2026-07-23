import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://zippy-joy-production-0dcf.up.railway.app',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://zippy-joy-production-0dcf.up.railway.app',
        changeOrigin: true,
      }
    }
  }
})
