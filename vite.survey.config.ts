import { defineConfig } from 'vite';

// The survey camera is built on its own, after the game, so the game's files do not change by a single byte because of it.
export default defineConfig({ base: './', build: { emptyOutDir: false, copyPublicDir: false, rollupOptions: { input: 'survey.html', output: { entryFileNames: 'assets/survey-[hash].js', chunkFileNames: 'assets/survey-[name]-[hash].js', assetFileNames: 'assets/survey-[hash][extname]' } } } });
