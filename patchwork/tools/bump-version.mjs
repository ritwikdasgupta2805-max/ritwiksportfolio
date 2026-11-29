// Cache-busting for a no-build site: stamps every module import with ?v=<version> and
// writes version.json, which index.html reads fresh on every visit.
//   node patchwork/tools/bump-version.mjs
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const v = Date.now().toString(36);
const skip = new Set(['tests', 'tools']);

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (!skip.has(name)) walk(p); continue; }
    if (!p.endsWith('.js')) continue;
    const src = readFileSync(p, 'utf8');
    const out = src.replace(/(from\s+['"]|import\(\s*['"])(\.{1,2}\/[^'"?]+\.js)(\?v=[^'"]*)?(['"])/g, `$1$2?v=${v}$4`);
    if (out !== src) writeFileSync(p, out);
  }
}
walk(root);
// index.html stays the same forever; it reads the current version from version.json.
writeFileSync(join(root, 'version.json'), JSON.stringify({ v }) + '\n');
console.log('PATCHWORK version', v);
