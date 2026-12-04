/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev:phone` serves HTTPS on the local network: phones allow the
// microphone only on secure pages. The certificate is self-signed.
export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works on any GitHub Pages path (/<repo>/).
  base: './',
  plugins: mode === 'phone' ? [basicSsl()] : [],
  server: { host: mode === 'phone' },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
}));
