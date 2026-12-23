import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ base: './', plugins: [react()], build: { outDir: 'dist', assetsInlineLimit: 120000, chunkSizeWarningLimit: 1500 } });
