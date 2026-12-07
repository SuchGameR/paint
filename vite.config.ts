import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  base: './', // GitHub Pages で相対パスが必要
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
})
