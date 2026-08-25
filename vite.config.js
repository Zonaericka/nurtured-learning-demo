import { defineConfig } from 'vite';

export default defineConfig({
  test: {
    environment: "happy-dom",
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
