import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));

/** The Electron main process and preload script. */
export default defineConfig({
  root: path('.'),
  ssr: { noExternal: true, external: ['electron'] },
  build: {
    ssr: true,
    target: 'node22',
    outDir: path('out/main'),
    emptyOutDir: true,
    rollupOptions: {
      input: { main: path('main/main.ts'), preload: path('main/preload.ts') },
      output: { format: 'cjs', entryFileNames: '[name].cjs', chunkFileNames: '[name].cjs' },
    },
  },
});
