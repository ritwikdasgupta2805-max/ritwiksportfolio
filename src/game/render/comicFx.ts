/**
 * The graphic-novel print pass (WebGL post-processing per camera). One shader,
 * three cameras (far backdrop, near backdrop, gameplay), each with its own
 * settings so depth reads through print, never blur:
 *  - colour-plate misregistration that widens with distance (the lane stays crisp),
 *  - ink outlines wherever colour or silhouette changes sharply,
 *  - a saturation and contrast push: colours are either clean and bold or near-neutral,
 *  - shadows shift hue towards the world's shadow colour instead of going grey,
 *  - a hot band of pure colour where light turns into shadow,
 *  - halftone dots printed in their own ink colour, sized by tone,
 *  - cross-hatching in the deepest shadows,
 *  - light paper grain and white flecks (never a grey veil),
 *  - per-world print styles: comic, ink wash, woodblock, watercolour,
 *  - colour floods: the scenery drops away into flat colour with speed rays or a halftone wall,
 *  - impact frames: the picture snaps to two-tone ink and paper for a beat.
 */
import * as Phaser from "phaser";

const FRAG = `
#define SHADER_NAME KAGE_COMIC_FS
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 uResolution;
uniform float uDot;
uniform float uHalftone;
uniform float uInk;
uniform float uInkW;
uniform float uMis;
uniform float uGrain;
uniform float uImpact;
uniform float uTime;
uniform vec3 uShadow;
uniform float uShadeHue;
uniform vec3 uDotCol;
uniform float uFade;
uniform vec3 uFadeCol;
uniform float uSat;
uniform float uContrast;
uniform vec3 uHot;
uniform float uHotAmt;
uniform float uHatch;
uniform float uHatchW;
uniform float uStyle;
uniform float uStyleAmt;
uniform vec3 uPaper;
uniform vec3 uInkCol;
uniform float uFlood;
uniform float uFloodMode;
uniform vec3 uFloodA;
uniform vec3 uFloodB;
uniform vec2 uFloodC;
varying vec2 outTexCoord;
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 uv = outTexCoord;
  vec2 px = uInkW / uResolution;
  vec4 base = texture2D(uMainSampler, uv);
  vec3 col = base.rgb;
  float a = base.a;
  // colour plates printed slightly out of register: red one way, blue the other
  if (uMis > 0.0) {
    vec2 m = uMis / uResolution;
    col.r = texture2D(uMainSampler, uv + vec2(m.x, m.y * 0.35)).r;
    col.b = texture2D(uMainSampler, uv - vec2(m.x * 0.8, m.y * 0.5)).b;
  }
  vec4 l = texture2D(uMainSampler, uv - vec2(px.x, 0.0));
  vec4 r = texture2D(uMainSampler, uv + vec2(px.x, 0.0));
  vec4 t = texture2D(uMainSampler, uv - vec2(0.0, px.y));
  vec4 b = texture2D(uMainSampler, uv + vec2(0.0, px.y));
  float e = length(vec2(lum(r.rgb) - lum(l.rgb), lum(b.rgb) - lum(t.rgb)));
  float ea = length(vec2(r.a - l.a, b.a - t.a));
  // watercolour: pigment bleeds into its neighbours
  if (uStyle > 2.5) col = mix(col, (l.rgb + r.rgb + t.rgb + b.rgb + col * 2.0) / 6.0, 0.55 * uStyleAmt);
  // saturation and contrast: bold colour, no mud
  float L0 = lum(col);
  col = clamp(mix(vec3(L0), col, uSat), 0.0, 1.0);
  vec3 sc = col / max(a, 0.001);
  sc = mix(sc, sc * sc * (3.0 - 2.0 * sc), uContrast);
  col = clamp(sc, 0.0, 1.0) * a;
  // distance takes on the sky's hue (never a grey veil)
  col = mix(col, uFadeCol * a, uFade);
  float L = lum(col);
  // shadows change hue and stay rich
  float dark = clamp((0.42 - L) / 0.36, 0.0, 1.0);
  vec3 sh = uShadow * (L / max(lum(uShadow), 0.04));
  col = mix(col, sh, dark * uShadeHue);
  // a hot band of pure colour where light turns to shadow (soft tone steps, not outlines)
  float band = smoothstep(0.02, 0.055, e) * (1.0 - smoothstep(0.085, 0.14, e)) * step(0.2, L) * step(L, 0.75) * step(0.5, a);
  col = mix(col, uHot * a, band * uHotAmt);
  // ink outlines
  float inkW = uStyle > 1.5 && uStyle < 2.5 ? 1.4 : 1.0;
  float edge = max(smoothstep(0.09 / inkW, 0.26 / inkW, e), smoothstep(0.25, 0.7, ea) * step(0.5, a));
  col = mix(col, uInkCol * a, edge * uInk);
  L = lum(col);
  vec2 p = gl_FragCoord.xy;
  // halftone in its own ink, dots grow with darkness
  vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p / uDot;
  float d = length(fract(q) - 0.5);
  float tone = clamp((0.56 - L) / 0.46, 0.0, 1.0);
  float rad = 0.68 * sqrt(tone);
  float dotm = (1.0 - smoothstep(rad - 0.07, rad + 0.07, d)) * step(0.04, tone);
  col = mix(col, uDotCol * a, dotm * uHalftone);
  // cross-hatching in the deepest shadows
  if (uHatch > 0.0) {
    float h1 = 1.0 - smoothstep(0.08, 0.2, abs(fract((p.x + p.y) / uHatchW) - 0.5));
    float h2 = 1.0 - smoothstep(0.08, 0.2, abs(fract((p.x - p.y) / uHatchW) - 0.5));
    float k1 = 1.0 - smoothstep(0.14, 0.22, L);
    float k2 = 1.0 - smoothstep(0.07, 0.13, L);
    col = mix(col, uInkCol * a, clamp(h1 * k1 + h2 * k2, 0.0, 1.0) * uHatch * step(0.5, a));
  }
  // Ben-Day dots in highlights, printed in warm paper tone
  float hi = clamp((L - 0.72) / 0.28, 0.0, 1.0);
  float d2 = 1.0 - smoothstep(0.15, 0.23, d);
  col = mix(col, col * vec3(1.0, 0.93, 0.84), d2 * hi * uHalftone * 0.6);
  // print styles
  if (uStyle > 0.5 && uStyle < 1.5) {
    // ink wash: tones become washes of blue-black ink on paper; strong accents survive
    float chroma = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
    float w = smoothstep(0.15, 0.95, L);
    vec3 wash = mix(uInkCol * 1.6 + vec3(0.02, 0.03, 0.08), uPaper, w);
    float bleed = vnoise(p / 26.0 + uv * 3.0) * 0.12;
    col = mix(col, (wash - bleed * (1.0 - w)) * a, uStyleAmt * (1.0 - smoothstep(0.35, 0.7, chroma)));
  } else if (uStyle > 1.5 && uStyle < 2.5) {
    // woodblock: flat posterised colour and the grain of the block
    vec3 post = floor(col / max(a, 0.001) * 4.0 + 0.5) / 4.0 * a;
    col = mix(col, post, uStyleAmt * 0.8);
    float grainW = sin((p.y + sin(p.x * 0.013) * 22.0 + vnoise(p * vec2(0.02, 0.4)) * 18.0) * 0.55);
    col *= 1.0 - uStyleAmt * 0.07 * smoothstep(0.55, 1.0, grainW);
  } else if (uStyle > 2.5) {
    // watercolour: darker pigment at the edges of washes, granulation, paper showing through
    col *= 1.0 - 0.3 * uStyleAmt * smoothstep(0.02, 0.1, e) * (1.0 - edge);
    float gran = vnoise(p / 5.0) * 0.5 + vnoise(p / 31.0) * 0.5;
    col *= 1.0 - 0.1 * uStyleAmt * gran;
    col = mix(col, uPaper * a, 0.08 * uStyleAmt * smoothstep(0.6, 0.95, vnoise(p / 60.0 + 3.0)));
  }
  // paper grain: light speckle and the odd white fleck, never a grey veil
  float n = hash(floor(p) + floor(uTime * 12.0) * 7.0);
  col += (n - 0.5) * uGrain * a;
  col = mix(col, uPaper * a, step(0.9985, n) * uGrain * 8.0);
  // the scenery drops away into flat colour
  if (uFlood > 0.0) {
    vec2 fd = p - uFloodC;
    vec3 fl;
    if (uFloodMode < 0.5) {
      float ang = atan(fd.y, fd.x) / 6.28318;
      float rays = step(0.5, fract(ang * 28.0 + sin(ang * 50.0) * 0.08));
      fl = mix(uFloodA, uFloodB, rays * smoothstep(40.0, 160.0, length(fd)));
    } else {
      vec2 fq = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p / (uDot * 2.2);
      float fr = 0.18 + 0.32 * clamp(length(fd) / uResolution.x, 0.0, 1.0);
      fl = mix(uFloodA, uFloodB, 1.0 - smoothstep(fr - 0.05, fr + 0.05, length(fract(fq) - 0.5)));
    }
    col = mix(col, fl, uFlood);
    a = mix(a, 1.0, uFlood);
  }
  if (uImpact > 0.0) {
    float s = step(0.42, lum(base.rgb));
    vec3 imp = mix(uInkCol, uPaper, s);
    col = mix(col, imp * a, uImpact);
  }
  // premultiplied output: colour can never exceed coverage
  gl_FragColor = vec4(min(max(col, 0.0), vec3(a)), a);
}
`;

export type RGB = [number, number, number];

export class ComicFX extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  dot = 5;
  halftone = 0.5;
  ink = 0.8;
  inkW = 1.5;
  mis = 1;
  grain = 0.03;
  impact = 0;
  shadow: RGB = [0.2, 0.1, 0.35];
  shadeHue = 0.4;
  dotCol: RGB = [0.15, 0.1, 0.4];
  fade = 0;
  fadeCol: RGB = [0.5, 0.5, 0.6];
  sat = 1.2;
  contrast = 0.3;
  hot: RGB = [1, 0.2, 0.4];
  hotAmt = 0;
  hatch = 0;
  hatchW = 5;
  style = 0;
  styleAmt = 0;
  paper: RGB = [1, 0.95, 0.85];
  inkCol: RGB = [0.04, 0.035, 0.08];
  flood = 0;
  floodMode = 0;
  floodA: RGB = [1, 0.2, 0.4];
  floodB: RGB = [1, 0.85, 0.2];
  floodC: [number, number] = [0, 0];
  constructor(game: Phaser.Game) {
    super({ game, name: "ComicFX", fragShader: FRAG });
  }
  onPreRender() {
    this.set2f("uResolution", this.renderer.width, this.renderer.height);
    this.set1f("uDot", this.dot);
    this.set1f("uHalftone", this.halftone);
    this.set1f("uInk", this.ink);
    this.set1f("uInkW", this.inkW);
    this.set1f("uMis", this.mis);
    this.set1f("uGrain", this.grain);
    this.set1f("uImpact", this.impact);
    this.set1f("uTime", this.game.loop.time / 1000);
    this.set3f("uShadow", ...this.shadow);
    this.set1f("uShadeHue", this.shadeHue);
    this.set3f("uDotCol", ...this.dotCol);
    this.set1f("uFade", this.fade);
    this.set3f("uFadeCol", ...this.fadeCol);
    this.set1f("uSat", this.sat);
    this.set1f("uContrast", this.contrast);
    this.set3f("uHot", ...this.hot);
    this.set1f("uHotAmt", this.hotAmt);
    this.set1f("uHatch", this.hatch);
    this.set1f("uHatchW", this.hatchW);
    this.set1f("uStyle", this.style);
    this.set1f("uStyleAmt", this.styleAmt);
    this.set3f("uPaper", ...this.paper);
    this.set3f("uInkCol", ...this.inkCol);
    this.set1f("uFlood", this.flood);
    this.set1f("uFloodMode", this.floodMode);
    this.set3f("uFloodA", ...this.floodA);
    this.set3f("uFloodB", ...this.floodB);
    this.set2f("uFloodC", this.floodC[0], this.floodC[1]);
  }
}

export const hexToRgb = (c: number): RGB => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
export const strToRgb = (s: string): RGB => hexToRgb(parseInt(s.slice(1), 16));
