import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const page = (name: string) => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig({
  // Relative, so the site works under a GitHub Pages repo subpath.
  base: './',
  build: {
    // Conservative, because the phone under test is old.
    target: 'es2020',
    rollupOptions: {
      input: { game: page('index.html'), controller: page('controller.html') },
    },
  },
});
