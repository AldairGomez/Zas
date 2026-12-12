import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * GitHub Pages publica los proyectos en https://usuario.github.io/<repo>/
 * (no en la raíz del dominio), así que los assets deben compilarse con esa
 * subruta como `base` para evitar pantallas en blanco y 404.
 *
 * - En GitHub Actions, GITHUB_REPOSITORY vale "usuario/nombre-del-repo", por
 *   lo que la base se calcula sola con el nombre real del repositorio.
 * - En local, `npm run dev` usa "/" y `npm run build` / `npm run preview`
 *   usan "/Zas/" (o lo que indiques en VITE_BASE_PATH).
 */
const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'Zas'
const pagesBase = process.env.VITE_BASE_PATH ?? `/${repoName}/`

export default defineConfig(({ command, mode }) => ({
  plugins: [react()],
  base: command === 'serve' && mode === 'development' ? '/' : pagesBase,
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
}))
