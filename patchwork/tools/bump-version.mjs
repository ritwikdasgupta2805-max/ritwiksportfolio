// Cache-busting for a no-build site: stamps every module import (and index.html's
// script/style links) with ?v=<version> so phones never mix old and new files.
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
const html = join(root, 'index.html');
writeFileSync(html, readFileSync(html, 'utf8').replace(/\.(js|css)\?v=[^"']*/g, `.$1?v=${v}`));
console.log('PATCHWORK version', v);
