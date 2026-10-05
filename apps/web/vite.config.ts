import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Permite abrir o front por um túnel (ex.: cloudflared) e repassa /api para a API local, para o navegador
    // de quem acessa falar com uma única origem. O Origin é reescrito para o permitido pela API (CORS_ORIGIN).
    allowedHosts: true,
    proxy: {
      '/api': { target: 'http://localhost:4000', xfwd: true, headers: { origin: 'http://localhost:5173' } },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
