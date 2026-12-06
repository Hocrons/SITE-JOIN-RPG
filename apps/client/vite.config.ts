import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const serverTarget = process.env.VTT_SERVER_URL ?? 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: {
      '/api': serverTarget,
      '/ws': { target: serverTarget.replace(/^http/, 'ws'), ws: true },
    },
  },
});
