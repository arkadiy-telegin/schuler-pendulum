import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// GitHub Pages serves this from /schuler-pendulum/, so the deploy workflow sets
// BASE_PATH. Everywhere else — dev, preview, Vercel, Netlify — stays at the root.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
});
