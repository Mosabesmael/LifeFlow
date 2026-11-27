import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwind(), appShell()],
    server: { port: 5173, strictPort: true }, 
    preview: { port: 5173, strictPort: true },
    define: { __LIFEFLOW_API_ORIGIN__: JSON.stringify(env.VITE_API_ORIGIN || 'http://localhost:5080') }
  }
})

function appShell(): Plugin {
  return {
    name: 'lifeflow-app-shell',
    apply: 'build',
    async writeBundle(output, bundle) {
      const destination = resolve(output.dir!, 'lifeflow-sw.js')
      const source = await readFile(destination, 'utf8')
      const assets = [...new Set(['/index.html', '/lifeflow.svg', '/lifeflow.webmanifest', ...Object.keys(bundle).map(name => `/${name}`)])].sort()
      const version = createHash('sha256').update(assets.join('\n')).update(source).digest('hex').slice(0, 16)
      await writeFile(destination, `self.LIFEFLOW_SHELL = ${JSON.stringify({ version, assets })};\n${source}`)
    }
  }
}
