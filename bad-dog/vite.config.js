import { defineConfig } from 'vite';
// Everything (models included) is inlined so the build is one JS file plus index.html.
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  build: { assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 20_000 },
});
