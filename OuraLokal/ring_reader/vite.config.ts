import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const root = process.cwd();
const digest = createHash('sha256');
function addTree(dir: string) {
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const p = resolve(dir, e.name);
    if (e.isDirectory()) addTree(p);
    else { digest.update(relative(root, p).replaceAll('\\', '/')); digest.update('\0'); digest.update(readFileSync(p)); }
  }
}
addTree(resolve(root, 'src')); addTree(resolve(root, 'public'));
for (const name of ['package-lock.json', 'vite.config.ts']) digest.update(readFileSync(resolve(root, name)));
const buildId = digest.digest('hex');
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  define: {

    __BUILD_ID__: JSON.stringify(buildId),
  },
});
