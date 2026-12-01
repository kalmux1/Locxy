import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

function finalizeExtensionBundle() {
  return {
    name: 'finalize-extension-bundle',
    closeBundle() {
      const outDir = resolve('extension/dist');
      const nestedHtml = resolve(outDir, 'extension/popup.html');
      const rootHtml = resolve(outDir, 'popup.html');

      if (existsSync(nestedHtml)) {
        const html = readFileSync(nestedHtml, 'utf8').replaceAll(
          '../assets/',
          './assets/'
        );
        writeFileSync(rootHtml, html, 'utf8');
        rmSync(resolve(outDir, 'extension'), { recursive: true, force: true });
      }

      mkdirSync(resolve(outDir, 'icons'), { recursive: true });
      copyFileSync('extension/manifest.json', resolve(outDir, 'manifest.json'));
      copyFileSync('extension/background.js', resolve(outDir, 'background.js'));
      copyFileSync('extension/content.js', resolve(outDir, 'content.js'));
      copyFileSync(
        'extension/icons/locxy-logo.png',
        resolve(outDir, 'icons/locxy-logo.png')
      );
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), finalizeExtensionBundle()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  worker: {
    format: 'es'
  },
  build: {
    outDir: 'extension/dist',
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        popup: resolve('extension/popup.html')
      }
    }
  }
});