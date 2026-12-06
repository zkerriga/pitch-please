/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev:phone` serves HTTPS on the local network: phones allow the
// microphone only on secure pages. The certificate is self-signed.
// `npm run dev` listens on IPv4 127.0.0.1: by default, Vite listens only on IPv6
// ::1, and the VS Code browser connects to 127.0.0.1, so it shows a white page.
export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works on any GitHub Pages path (/<repo>/).
  base: './',
  plugins: mode === 'phone' ? [basicSsl()] : [],
  server: { host: mode === 'phone' ? true : '127.0.0.1' },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
}));
