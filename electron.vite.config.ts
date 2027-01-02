import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  main: {
    build: { externalizeDeps: true, watch: {} },
  },
  preload: {
    build: { externalizeDeps: true },
  },
  renderer: {
    plugins: [tailwindcss(), react()],
    // Only a worker uses it, so it would be found late and reload the app.
    optimizeDeps: { exclude: ['onnxruntime-web'] },
    server: {
      watch: {
        ignored: ['**/*.test.*', '**/*.stories.*'],
      },
    },
  },
});
