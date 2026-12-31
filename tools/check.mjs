// Syntax-checks every inline <script> in index.html plus sw.js. Compiles only; runs nothing.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let failed = 0;
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
scripts.forEach((code, i) => {
  try { new vm.Script(code, { filename: `index.html<script ${i + 1}>` }); }
  catch (e) { failed++; console.error(`FAIL inline script ${i + 1}: ${e.message}`); }
});
try { new vm.Script(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { filename: 'sw.js' }); }
catch (e) { failed++; console.error(`FAIL sw.js: ${e.message}`); }
for (const f of ['package.json', 'manifest.webmanifest']) {
  try { JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8')); }
  catch (e) { failed++; console.error(`FAIL ${f}: ${e.message}`); }
}
if (failed) { console.error(`${failed} check(s) failed`); process.exit(1); }
console.log(`OK: ${scripts.length} inline scripts + sw.js + JSON files`);
