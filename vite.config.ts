import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const page = (name: string) => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig({
  // Relative, so the site works under a GitHub Pages repo subpath.
  base: './',
  // Shown on both pages, and in the QR link to get past cached copies of the phone page.
  define: {
    __BUILD__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? `local-${Date.now().toString(36)}`),
  },
  build: {
    // Conservative, because the phone under test is old.
    target: 'es2020',
    rollupOptions: {
      input: { game: page('index.html'), controller: page('controller.html'), gamepad: page('gamepad/phone/index.html') },
    },
  },
});
