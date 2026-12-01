import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://devtools.vivekbhange.tech',
  trailingSlash: 'always',
  // Keep every script in its own file so the Content-Security-Policy needs no 'unsafe-inline' scripts.
  vite: { build: { assetsInlineLimit: 0 }, worker: { format: 'es' } },
});
