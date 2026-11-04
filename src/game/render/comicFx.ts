/**
 * The graphic-novel print pass (WebGL post-processing per camera):
 *  - ink outlines wherever colour or silhouette changes sharply,
 *  - halftone dots that grow in shadow and take the world's own shadow colour,
 *  - faint Ben-Day dots in highlights,
 *  - a pixel or two of colour-plate misregistration,
 *  - paper grain,
 *  - impact frames: the picture snaps to two-tone ink and paper for a beat.
 * Driven by luminance, so shading follows the lit and unlit sides of every surface
 * rather than sitting on top as a uniform texture.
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
uniform float uFade;
uniform vec3 uFadeCol;
varying vec2 outTexCoord;
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 uv = outTexCoord;
  vec2 px = uInkW / uResolution;
  vec4 base = texture2D(uMainSampler, uv);
  vec3 col = base.rgb;
  float a = base.a;
  if (uMis > 0.0) {
    vec2 m = uMis / uResolution;
    col.r = texture2D(uMainSampler, uv + vec2(m.x, 0.0)).r;
    col.b = texture2D(uMainSampler, uv - vec2(0.0, m.y)).b;
  }
  if (uInk > 0.0) {
    vec4 l = texture2D(uMainSampler, uv - vec2(px.x, 0.0));
    vec4 r = texture2D(uMainSampler, uv + vec2(px.x, 0.0));
    vec4 t = texture2D(uMainSampler, uv - vec2(0.0, px.y));
    vec4 b = texture2D(uMainSampler, uv + vec2(0.0, px.y));
    float e = length(vec2(lum(r.rgb) - lum(l.rgb), lum(b.rgb) - lum(t.rgb)));
    float ea = length(vec2(r.a - l.a, b.a - t.a));
    float edge = max(smoothstep(0.09, 0.26, e), smoothstep(0.25, 0.7, ea) * step(0.5, a));
    col = mix(col, vec3(0.035, 0.03, 0.07), edge * uInk);
  }
  // push a layer back (atmospheric depth) so the characters read in front of it
  col = mix(col, uFadeCol * a, uFade);
  float L = lum(col);
  vec2 p = gl_FragCoord.xy;
  vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p / uDot;
  float d = length(fract(q) - 0.5);
  float dark = clamp((0.44 - L) / 0.36, 0.0, 1.0);
  float rad = 0.64 * sqrt(dark);
  float dotm = (1.0 - smoothstep(rad - 0.08, rad + 0.08, d)) * step(0.03, dark);
  vec3 shade = mix(col * 0.5, uShadow, 0.45);
  col = mix(col, shade, dotm * uHalftone);
  float hi = clamp((L - 0.7) / 0.3, 0.0, 1.0);
  float d2 = 1.0 - smoothstep(0.16, 0.24, d);
  col = mix(col, col * vec3(1.0, 0.94, 0.86), d2 * hi * uHalftone * 0.7);
  float n = fract(sin(dot(floor(p) + floor(uTime * 12.0) * 7.0, vec2(12.9898, 78.233))) * 43758.5453);
  col += (n - 0.5) * uGrain;
  if (uImpact > 0.0) {
    float s = step(0.42, lum(base.rgb));
    vec3 imp = mix(vec3(0.035, 0.03, 0.07), vec3(1.0, 0.96, 0.88), s);
    col = mix(col, imp, uImpact);
  }
  // premultiplied output: colour can never exceed coverage
  gl_FragColor = vec4(min(max(col, 0.0), vec3(a)), a);
}
`;

export class ComicFX extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  dot = 5;
  halftone = 0.5;
  ink = 0.8;
  inkW = 1.5;
  mis = 1;
  grain = 0.03;
  impact = 0;
  shadow: [number, number, number] = [0.2, 0.1, 0.35];
  fade = 0;
  fadeCol: [number, number, number] = [0.5, 0.5, 0.6];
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
    this.set3f("uShadow", this.shadow[0], this.shadow[1], this.shadow[2]);
    this.set1f("uFade", this.fade);
    this.set3f("uFadeCol", this.fadeCol[0], this.fadeCol[1], this.fadeCol[2]);
  }
}

export const hexToRgb = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
