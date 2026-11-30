// Cache-busting for a no-build site (same approach as GRID POP): stamps every relative module
// import with ?v=<version>, writes version.json (the loader and the offline cache read it) and
// stamps sw.js so phones install the new offline copy.
//   node crossword/tools/bump-version.mjs
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const v = process.argv[2] || Date.now().toString(36);
const skip = new Set(['tests', 'tools']);

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (!skip.has(name)) walk(p); continue; }
    if (!p.endsWith('.js') || name === 'sw.js') continue;
    const src = readFileSync(p, 'utf8');
    const out = src.replace(/(from\s+['"]|import\(\s*['"])(\.{1,2}\/[^'"?]+\.js)(\?v=[^'"]*)?(['"])/g, `$1$2?v=${v}$4`);
    if (out !== src) writeFileSync(p, out);
  }
}
walk(root);

// Every file the game needs at runtime, for the offline cache (sw.js precaches these).
const files = [];
const skipFiles = new Set(['README.md', 'version.json', 'sw.js', 'index.html', 'manifest.webmanifest']);
(function list(dir, rel) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name), r = rel ? `${rel}/${name}` : name;
    if (statSync(p).isDirectory()) { if (!skip.has(name)) list(p, r); continue; }
    if (skipFiles.has(r) || name.startsWith('.') || name.endsWith('.txt')) continue;
    files.push(r);
  }
})(root, '');

writeFileSync(join(root, 'version.json'), JSON.stringify({ v, files }) + '\n');
const swPath = join(root, 'sw.js');
writeFileSync(swPath, readFileSync(swPath, 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${v}';`));
console.log('CROSSWORD version', v, `(${files.length} files)`);
