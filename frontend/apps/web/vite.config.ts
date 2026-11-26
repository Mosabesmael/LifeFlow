import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwind()],
    server: { port: 5173, strictPort: true }, 
    preview: { port: 5173, strictPort: true },
    define: { __LIFEFLOW_API_ORIGIN__: JSON.stringify(env.VITE_API_ORIGIN || 'http://localhost:5080') }
  }
})
