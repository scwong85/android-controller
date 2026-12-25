import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));

/** The window. It holds the phone connection and the mapping. */
export default defineConfig({
  root: path('renderer'),
  base: './',
  define: {
    __BUILD__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? `local-${Date.now().toString(36)}`),
  },
  build: { outDir: path('out/renderer'), emptyOutDir: true },
});
