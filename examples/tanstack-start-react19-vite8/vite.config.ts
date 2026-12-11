import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const port = Number(process.env.PORT ?? 5173)

export default defineConfig({
  plugins: [tailwindcss(), tanstackStart({ srcDirectory: 'src' }), react()],
  server: {
    host: '127.0.0.1',
    port,
    strictPort: true,
  },
  build: {
    target: 'esnext',
  },
})
