import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/porovnu_app/',
  plugins: [react()],
  build: {outDir: '../../docs', emptyOutDir: true},
});
