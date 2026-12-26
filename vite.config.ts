import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: './', // fonctionne à la racine d'un domaine comme dans un sous-dossier (GitHub Pages)
  plugins: [react()],
})
