import { defineConfig } from 'vite';

// Relative base: the same build works at darshniak.github.io/<any-repo-name>/
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } });
