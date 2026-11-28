import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/gs-smart-leads/',
  devtools: {
    apply: 'serve',
  },
  plugins: [react()],
})
