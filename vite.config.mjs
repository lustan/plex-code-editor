import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        editor: resolve(process.cwd(), 'editor.html'),
        popup: resolve(process.cwd(), 'popup.html'),
        sticky: resolve(process.cwd(), 'sticky.html'), // 新增便签页面
      }
    },
    outDir: 'dist',
    emptyOutDir: true,
  }
});