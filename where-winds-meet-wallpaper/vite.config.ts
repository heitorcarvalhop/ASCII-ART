import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';

const root = dirname(fileURLToPath(import.meta.url));

/**
 * Dev-only helper: lets the page POST a captured frame (data URL / PNG) to `captures/<name>` so screenshots at
 * exact resolutions can be saved without a headless browser. Never part of the production build.
 */
function captureEndpoint(): Plugin {
  return {
    name: 'wwm-capture',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__capture', (req, res) => {
        const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
        if (req.method !== 'POST' || !/^[a-z0-9_.-]{1,64}\.(png|jpg|json)$/i.test(name)) {
          res.statusCode = 400;
          res.end('bad request');
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          const dir = resolve(root, 'captures');
          mkdirSync(dir, { recursive: true });
          const body = Buffer.concat(chunks);
          const text = body.toString('utf8');
          const m = /^data:[^;]+;base64,(.*)$/s.exec(text);
          writeFileSync(resolve(dir, name), m ? Buffer.from(m[1], 'base64') : body);
          res.end('ok');
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [captureEndpoint()],
  build: {
    target: 'es2020',
    outDir: 'dist',
    emptyOutDir: true,
    // fonts are inlined as data URIs: file:// loading of separate font files is not guaranteed inside the WE browser
    assetsInlineLimit: 200_000,
    chunkSizeWarningLimit: 1000, // three.js alone is ~600 KB; the wallpaper loads from disk, not over a network
    rollupOptions: {
      input: { main: resolve(root, 'index.html') },
      // classic script (not an ES module): ES modules cannot be loaded from file:// by Chromium
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
  server: { host: '127.0.0.1' },
  test: { include: ['tests/**/*.test.ts'] },
});
