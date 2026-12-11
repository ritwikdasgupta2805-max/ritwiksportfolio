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
cpSync("public/art", "standalone/art", { recursive: true });
cpSync("public/audio", "standalone/audio", { recursive: true });
// the typefaces travel with the game (no Google Fonts request: it looks the same offline)
cpSync("public/fonts", "standalone/fonts", { recursive: true });
// the privacy policy (Google Play links to it): ritwiksportfolio.com/kage/privacy/
cpSync("public/privacy", "standalone/privacy", { recursive: true });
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
<link rel="stylesheet" href="fonts/fonts.css?v=${BUILD}">
<link rel="stylesheet" href="kage.css?v=${BUILD}">
<link rel="preload" as="image" href="art/intro-cover-v2.webp" fetchpriority="high">
<link rel="preload" as="image" href="art/intro-raid-v1.webp">
<link rel="preload" as="image" href="art/intro-aki-c.webp">
<link rel="preload" as="image" href="art/ui/ctl-slash.webp">
<link rel="preload" as="image" href="art/ui/ctl-jump.webp">
<link rel="preload" as="image" href="art/ui/ctl-sprint.webp">
<link rel="preload" as="image" href="art/ui/ctl-sprint-blank.webp">
<link rel="preload" as="image" href="art/ui/ctl-weapon-v2.webp">
<link rel="preload" as="image" href="art/ui/btn-pause-v1.webp">
<link rel="preload" as="image" href="art/ui/btn-sound-v1.webp">
<link rel="preload" as="image" href="art/ui/btn-mute-v1.webp">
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
