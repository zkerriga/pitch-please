/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { text, isPlainKey } from './src/text/index.ts';
import { colors, type ColorName } from './src/tokens.ts';

// %text.key% in index.html: a text that must be in the HTML file itself, for example the meta
// description (link previews do not run scripts). The other texts come from main.ts (applyTexts).
// %color.name%: a color from src/tokens.ts that the page needs before the script runs.
const htmlTexts: Plugin = {
  name: 'html-texts',
  transformIndexHtml: (html) =>
    html
      .replace(/%text\.(\w+)%/g, (_, key: string) => {
        if (!isPlainKey(key)) throw new Error(`index.html: no text for the key "${key}"`);
        return text[key];
      })
      .replace(/%color\.(\w+)%/g, (_, name: string) => {
        if (!(name in colors)) throw new Error(`index.html: no color "${name}" in src/tokens.ts`);
        return colors[name as ColorName];
      }),
};

// `npm run dev:phone` serves HTTPS on the local network: phones allow the
// microphone only on secure pages. The certificate is self-signed.
// `npm run dev` listens on IPv4 127.0.0.1: by default, Vite listens only on IPv6
// ::1, and the VS Code browser connects to 127.0.0.1, so it shows a white page.
export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works on any GitHub Pages path (/<repo>/).
  base: './',
  plugins: [htmlTexts, ...(mode === 'phone' ? [basicSsl()] : [])],
  server: { host: mode === 'phone' ? true : '127.0.0.1' },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
}));
