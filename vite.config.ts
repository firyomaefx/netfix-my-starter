import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
  // @cloudflare/vite-plugin 2.2 reads cloudflare.config.ts (cf config); it no longer reads wrangler.jsonc.
  plugins: [react(), tailwindcss(), cloudflare()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
  },
});
