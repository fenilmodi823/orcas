import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const CRITICAL_FONT_RE =
  /archivo-latin-wdth-normal-.*\.woff2$|jetbrains-mono-latin-400-normal-.*\.woff2$/;

function preloadCriticalFonts(): Plugin {
  return {
    name: 'preload-critical-fonts',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const tags = Object.keys(ctx.bundle)
          .filter((file) => CRITICAL_FONT_RE.test(file))
          .sort()
          .map((file) => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              as: 'font',
              type: 'font/woff2',
              crossorigin: true,
              href: `/${file}`,
            },
            injectTo: 'head' as const,
          }));
        return { html, tags };
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadCriticalFonts()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    watch: {
      usePolling: process.env.CHOKIDAR_USEPOLLING === 'true',
    },
  },
  worker: {
    // satellite.js 7.x ships a WASM pthreads worker (dist/wasm/) that Vite's
    // static analysis reaches once anything imports satrecFromOmm/propagate
    // directly (not just through @orcas/scene). That worker's own generated
    // code uses a top-level `await import(...)`, which the default 'iife'
    // worker format can't represent — 'es' can, natively. ORCAS never calls
    // the WASM bulk-propagation API itself (brief Part 4.4, P4.D18 —
    // deferred), this only fixes the build being able to see the file.
    format: 'es',
  },
  build: {
    // Three.js r187 core alone is ~743 kB minified (~188 kB gz); split stable vendor libraries
    // into dedicated cacheable chunks so app and daily-data deploys never invalidate them.
    chunkSizeWarningLimit: 760,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-three', test: /[\\/]node_modules[\\/]three[\\/]/, priority: 35 },
            { name: 'vendor-three-stdlib', test: /[\\/]node_modules[\\/]three-stdlib[\\/]/, priority: 30 },
            { name: 'vendor-r3f', test: /[\\/]node_modules[\\/]@react-three[\\/]/, priority: 25 },
            { name: 'vendor-motion', test: /[\\/]node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/, priority: 20 },
            { name: 'vendor-react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 15 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    passWithNoTests: true,
  },
});
