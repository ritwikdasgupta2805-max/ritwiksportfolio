// Builds the single-page KAGE bundle (no Next.js runtime) into ./standalone/.
// Run after `STATIC_EXPORT=1 next build` so Tailwind CSS is freshly compiled.
import { build } from "esbuild";
import { cpSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
const BUILD = Date.now().toString(36);

mkdirSync("standalone", { recursive: true });
await build({
  entryPoints: ["src/standalone/main.tsx"],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2020", "safari15"],
  charset: "utf8",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".css": "empty" },
  tsconfig: "tsconfig.json",
  outfile: "standalone/kage.js",
});
const css = readdirSync("out/_next/static/css").find((f) => f.endsWith(".css"));
cpSync(`out/_next/static/css/${css}`, "standalone/kage.css");
writeFileSync(
  "standalone/index.html",
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="description" content="KAGE. A lone samurai, an endless road. Jump, slash, survive.">
<meta name="theme-color" content="#0a0b10">
<title>KAGE</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bangers&family=Shippori+Mincho:wght@500;700;800&family=Yuji+Syuku&display=swap">
<link rel="stylesheet" href="kage.css?v=${BUILD}">
<style>
  html, body { height: 100%; background: #0a0b10; color: #f3ead8; margin: 0; overflow: hidden; }
  #root { height: 100%; }
  #boot { position: fixed; inset: 0; display: grid; place-items: center; font: 48px/1 serif; color: rgba(243,234,216,.6); background: #0a0b10; }
</style>
</head>
<body>
<div id="root"><div id="boot">影</div></div>
<script src="kage.js?v=${BUILD}"></script>
</body>
</html>
`,
);
console.log("standalone/ built");
