import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    proxy: {
      '/api/mangadex': {
        target: 'https://api.mangadex.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/mangadex/, ''),
        headers: {
          'User-Agent': 'RainManga/1.0',
        },
      },
      '/api/md-covers': {
        target: 'https://uploads.mangadex.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/md-covers/, ''),
        headers: {
          Referer: 'https://mangadex.org/',
        },
      },
    },
  },
});
