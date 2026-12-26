import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base keeps static builds working on both root (guyugnnmb.github.io)
  // and repo subpaths (guyugnnmb.github.io/Person_web) without config changes.
  base: './',
});
