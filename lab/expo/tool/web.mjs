// Builds the web version into dist-web. It works from any folder of any server: the address
// it was opened at is found when the page loads and takes the place of a placeholder.
import { execFileSync } from 'node:child_process';
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), out = path.join(root, 'dist-web'), mark = '/__lab__';
rmSync(out, { recursive: true, force: true });
execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', out], { cwd: root, stdio: 'inherit', env: { ...process.env, LAB_BASE: mark, CI: '1' } });

const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.join(f.parentPath, f.name));
for (const file of files.filter((f) => /\.(js|css)$/.test(f))) {
  const text = readFileSync(file, 'utf8');
  if (!text.includes(mark)) continue;
  const up = path.relative(path.dirname(file), out);
  writeFileSync(file, file.endsWith('.css') ? text.replaceAll(`${mark}/`, `${up}/`)
    : text.replaceAll(`\\"${mark}\\"`, '\\"\\"').replace(/(["'`])\/__lab__([^"'`]*)\1/g, (_, q, rest) => (rest ? `(globalThis.__lab+${q}${rest}${q})` : 'globalThis.__lab')));
  if (readFileSync(file, 'utf8').includes(mark)) throw new Error(`${file} still has a fixed address`);
}
const page = path.join(out, 'index.html');
const find = `<script>globalThis.__lab=location.pathname.replace(/\\/(index\\.html|auto|(test|group|x)\\/.*)?$/,'');if(/index\\.html$/.test(location.pathname))history.replaceState(null,'',__lab+'/'+location.search);document.write('<base href="'+__lab+'/">')</script>`;
writeFileSync(page, readFileSync(page, 'utf8').replace('<head>', `<head>\n    ${find}`).replaceAll(`"${mark}/`, '"./').replace('content="width=device-width', 'content="viewport-fit=cover, width=device-width'));
cpSync(path.join(root, 'node_modules/canvaskit-wasm/bin/full/canvaskit.wasm'), path.join(out, 'canvaskit.wasm'));
console.log(`\n${out} is ready`);
