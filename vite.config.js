import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: path.resolve('index.html'),
        admin: path.resolve('admin.html'),
      },
    },
  },
});
