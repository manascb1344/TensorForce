import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // Load the shared repo-root .env
  envDir: "..",
  server: { port: 5173 }
})
