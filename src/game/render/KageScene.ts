import { BOSSES } from "../sim/campaign";
import { prefs } from "../prefs";
import { haptic } from "../haptics";
/**
 * Draws the simulation. Three cameras:
 *   bg    – sky, sun, clouds, far/mid/near parallax (screen pixels)
 *   world – terrain, samurai, enemies, projectiles, effects (zoomed world units)
 *   fg    – grass in front of the action, depth fade, petals, flashes
 */
import { GolemSprite, loadGolemArt } from "./golemArt";
import { NIGHTMARE, PanoStrip, panoFor, setNightmare } from "./panoStrip";
import { ARROW_ART, ArcherSprite, archerDraw, drawArcher, loadArcherArt } from "./archerArt";
import { MountainFX, drawPickup } from "./mountain";
import { FloatsView } from "./floatsView";
import { SPIRIT_DECOR, SPIRIT_FLOATS } from "../sim/spiritLayout";
import { SpiritMist } from "./spiritMist";
import { FloatPilot } from "../sim/floatPilot";
import { ensurePerch, PERCH_ORIGIN, PERCH_SIZE, type PerchStyle } from "./perchArt";
import { RockFX, drawColossus, drawCrawler, drawEndMassif, drawLavaGlow, drawObsidian, drawRockProj, drawShards, drawSlamWarning, drawWave } from "./rockArt";
import { FightPilot, GRAVE, MOVES, SENSEI, moveTiming } from "../sim/fight";

/** a fight move's full length (startup, active, recovery), for pacing its drawing */
import { BossSprite, loadBossArt } from "./bossSprite";
export const PANEL_ART = [1, 2, 3, 4, 5].map((i) => `art/panel-cut-${i}-v1.webp`);
import { SkyEyes, loadSkyEyes } from "./eyeSky";
import { GRAVE_GROUND, GRAVE_SCARS, GraveField, GraveSprite, loadGraveArt } from "./graveArt";
import { NINJA_MOVES, NINJA_RUN, NinjaSprite, loadNinjaArt } from "./ninjaSprite";
import { HeroSprite, KAGE_ARMS, KAGE_MOVES, KAGE_RUN, loadHeroArt } from "./heroSprite";
import { HordeView } from "./hordeView";
import { SenseiView } from "./senseiView";
import { FIG } from "./figScale";
import { KniferSprite, KunaiSprite, loadKniferArt } from "./knifeArt";
import { ObstacleSprite, loadObstacleArt } from "./obstacleArt";
import { FireballSprite, ThrowerSprite, TorchSprite, loadFireArt } from "./fireArt";
import { GHOST, HORDE } from "../sim/horde";
import { crumb, freeTexture, releaseCanvas } from "../crumbs";
import * as Phaser from "phaser";
import { DUEL, ENEMY, ROCKS, SLASH, STEP, WEAPON, stageAt, UNITS_PER_METRE } from "../sim/config";
import { createRun, type TerrainGenerator } from "../sim/generator";
import { AutoPilot } from "../sim/autopilot";
import { randomSeed } from "../sim/rng";
import type { Sim, SimEvent, SimInput } from "../sim/sim";
import type { Platform } from "../sim/course";
import { audio } from "../audio/AudioManager";
import { EnvironmentDirector } from "./environment";
import { ENEMY_FAR, ENEMY_INK, HERO_FAR, HERO_INK, blendTerrain, colorScript, lerpColor, lerpHex, paletteByKey, paletteFor, type Palette } from "./palettes";
import { endlessSetup, levelPalette, type RunSetup } from "../sim/levelPlan";
import type { SimOptions } from "../sim/sim";
import { DuelPilot } from "../sim/duelpilot";
import { attackOf } from "../sim/boss";
import type { LevelDef } from "../sim/campaign";
import { enemyPose, heroPose, type HeroAnim } from "./poses";
import { bladeSegment, drawGlint, drawRig, type RigStyle } from "./rig";
import { drawPlatform, GraphicsPen, platformBounds } from "./terrainArt";
import { SIL } from "./silTone";
/** the dark of the sensei's rock at the end of Temple Road */
const SENSEI_DARK = 0x160a08;
import { GiantFoeSprite, loadGiantFoes } from "./giantFoes";
import { buttonScale, uiProgress } from "../uiProgress";
import { buildNightmareGround, nightmareGroundReady, NM_DEPTH, preloadNightmareGround } from "./nightmareGround";
import { BossView } from "./bossView";
import { ComicFX, strToRgb } from "./comicFx";
/** bosses whose duel intro is an illustrated splash (drawn by the React overlay) */
const DUEL_ART_BOSSES = new Set<string>(["crimson-ronin", "silent-kunoichi", "gravekeeper"]);
import { BASE_POSE, CharacterView, type CastId } from "./character";
import { enemyFrame, heroFrame } from "./charPoses";
import { newBoss, type BossState } from "../sim/boss";
import type { BossId } from "../sim/campaign";

/** Progress saved when a milestone (the start of a world) is crossed. */
export interface Checkpoint {
  stage: number;
  points: number;
  kills: number;
  bestCombo: number;
  sprintBonus: number;
  distance: number;
  stagesCleared: number;
}

export interface SceneHooks {
  onEvent: (e: SimEvent, sim: Sim) => void;
  onFrame: (sim: Sim) => void;
  onOver: (sim: Sim) => void;
  /** a fall he could get up from: spend a life (true: one was left, so he gets up) */
  spendLife: (sim: Sim) => boolean;
  onComplete: (sim: Sim) => void;
}

/** What a run is: the endless journey, or one campaign level with its weapon and bosses. */
export interface RunOpts {
  setup: RunSetup;
  sim: SimOptions;
  level?: LevelDef;
  endless: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: number;
  g: number;
  kind: "dot" | "puff" | "cut" | "streak" | "burst";
  a?: number;
  /** the held drawing (effects animate on twos, like hand-drawn effects) */
  hx?: number;
  hy?: number;
  hk?: number;
  hvx?: number;
  hvy?: number;
}

const HERO_STYLE: RigStyle = { costume: "ronin", ink: HERO_INK, far: HERO_FAR, accent: 0x8a6b2a, steel: 0x3b414d, edge: 0xeef3fa };

/** pooled ground canvases (reused all session); pieces are painted at up to 1× into a corner of one */
const PLAT_W = 2048, PLAT_H = 660;

/** the illustrated sensei's height in world units (KAGE is 76): a giant, seated on his mountain */
const SENSEI_H = 270;

/** where the cave's entrance (the floor of its mouth) is across the end-wall picture, as a fraction of its width */
const CAVE_MOUTH = 0.35;

export class KageScene extends Phaser.Scene {
  hooks!: SceneHooks;
  sim!: Sim;
  gen!: TerrainGenerator;
  running = false;
  paused = false;
  demo = false;
  private pilot: AutoPilot | null = null;
  private acc = 0;
  /** a thought bubble or story panel is up: opponents hold off */
  calm = false;
  /** Positions before the latest sim step, so frames can be drawn between steps (no 2-3-2 step judder). */
  private prevPos: { o: { x: number; y: number }; x: number; y: number }[] = [];
  private lerped: { o: { x: number; y: number }; x: number; y: number }[] = [];
  /** the duel boss's place relative to him, and her height off the ground: drawn in between steps too */
  private bossPrev: { o: { rel: number; air: number }; rel: number; air: number } | null = null;
  private bossLerped: { rel: number; air: number } | null = null;
  private input0: SimInput = { jump: false, slash: false };
  /** the first run's lessons still to give (jump, slash), a shadow autopilot that knows when each is needed, and the one being waited on */
  private teach: Set<"jump" | "slash"> | null = null;
  private coach: AutoPilot | null = null;
  private teachHold: "jump" | "slash" | null = null;
  get teaching() {
    return !!this.teach;
  }
  /** teach the first run: hold the world at the first jump and the first foe until the player does it */
  setTeach(on: boolean) {
    this.teach = on ? new Set(["jump", "slash"]) : null;
    this.coach = on ? new AutoPilot(0) : null;
    this.teachHold = null;
  }
  private slowmo = 0;
  private punch = 0;
  private tilt = 0;
  private camClock = 0;
  private camHeld: { x: number; y: number; z: number; r: number } | null = null;
  private overSent = false;
  /** lives were bought after a fall (an ad): he gets up without spending one */
  private reviving = false;
  /** after a fall he could get up from: get him up (lives were added); false if the run cannot go on that way */
  revive() {
    if (!this.overSent || !this.sim.canRespawn) return false;
    this.overSent = false;
    this.reviving = true;
    return true;
  }

  private bgLayer!: Phaser.GameObjects.Layer;
  private bgNearLayer!: Phaser.GameObjects.Layer;
  private nearCam!: Phaser.Cameras.Scene2D.Camera;
  private worldLayer!: Phaser.GameObjects.Layer;
  private fgLayer!: Phaser.GameObjects.Layer;
  private worldCam!: Phaser.Cameras.Scene2D.Camera;
  /**
   * KAGE's own layer and camera: it follows the action camera exactly, but prints him with a light
   * touch. The action plate's heavy ink and hatching suit drawn shapes; on an illustrated character
   * they would re-ink every brushstroke and muddy him.
   */
  private heroLayer!: Phaser.GameObjects.Layer;
  private heroCam!: Phaser.Cameras.Scene2D.Camera;
  private fgCam!: Phaser.Cameras.Scene2D.Camera;

  private env!: EnvironmentDirector;
  /** Level 5: wind, the Valley of the Dead and its spirit */
  private mountain!: MountainFX;
  private flash!: Phaser.GameObjects.Rectangle;
  /** where each stage's ground begins (for blending terrain colours across a boundary) */
  private stageStart = new Map<number, number>();

  private terrain = new Map<number, { img: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics; body: Phaser.GameObjects.Rectangle | null; key: string; x1: number; ropes?: Phaser.GameObjects.Rope[]; slot?: { tex: Phaser.Textures.CanvasTexture; busy: boolean }; frame?: string }>();
  private actors!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private particles: Particle[] = [];
  private sfxText: { text: Phaser.GameObjects.Text; life: number; max: number; x: number; y: number; rot: number }[] = [];
  private fxClock = 0;
  private trail: { base: { x: number; y: number }; tip: { x: number; y: number }; t: number }[] = [];
  private popups: { text: Phaser.GameObjects.Text; life: number; x: number; y: number }[] = [];

  private anim: HeroAnim = { phase: 0, swordOut: 0 };
  private duelPilot: DuelPilot | null = null;
  private completeSent = false;
  private completeT = 0;
  private bossView: BossView | null = null;
  /** the boss as illustrated artwork (on the character layer, behind KAGE) */
  private bossSprite: BossSprite | GraveSprite | null = null;
  /** the Gravekeeper's fight: his dead and his effects */
  private graveField: GraveField | null = null;
  private heroView: CharacterView | null = null;
  /** KAGE as illustrated artwork (drawn in place of the rig once the image has loaded) */
  private heroSprite: HeroSprite | null = null;
  /** Level 8: the ghost army (its painting, ground and warriors), and the screen-space plate its painting is on */
  private hordeView: HordeView | null = null;
  /** Level 10: the sensei's field and everyone in it */
  private senseiView: SenseiView | null = null;
  /** a level drawn on its own painting (the ghost army, the sensei): none of the coded world */
  private get painted() {
    return !!this.hordeView || !!this.senseiView;
  }
  private backLayer!: Phaser.GameObjects.Layer;
  private enemyViews = new Map<number, CharacterView>();
  /** sword ninjas as illustrated artwork (on KAGE's lightly printed layer, behind him) */
  private ninjaSprites = new Map<number, NinjaSprite>();
  private archerSprites = new Map<number, ArcherSprite>();
  private golemSprites = new Map<number, GolemSprite>();
  private arrowImgs: Phaser.GameObjects.Image[] = [];
  /** the knife throwers (the illustrated kunoichi) and their kunai in flight */
  private kniferSprites = new Map<number, KniferSprite>();
  /** the burning village's own opponents: the torch-bearers (its swordsmen) and the fire-throwers (its knife-throwers) */
  private torchSprites = new Map<number, TorchSprite>();
  private giantFoes = new Map<number, GiantFoeSprite>();
  private throwerSprites = new Map<number, ThrowerSprite>();
  private fireballImgs: FireballSprite[] = [];
  private get burning() {
    return this.runOpts.level?.world === "burning";
  }
  /** this opponent is drawn as the burning village's own (torch-bearer, fire-thrower): there, and half of them in
   *  the Nightmare (fixed by its id) */
  private fiery(id: number) {
    return this.burning || (this.nightmare && ((id * 2654435761) >>> 0) % 2 === 0);
  }
  /** the painted obstacles on screen, by obstacle id */
  private obstacleSprites = new Map<number, ObstacleSprite>();
  private kunaiImgs: KunaiSprite[] = [];
  /** Level 6: rock chips, dust, embers off the lava, falling ash; the great rock formation at the road's end */
  private rockFx = new RockFX();
  private endG!: Phaser.GameObjects.Graphics;
  /**
   * After the graphics were reset and given back: everything painted on a canvas (the scenery, the sky, glows,
   * particles) has to be sent to the graphics chip again, or it comes back blank.
   */
  restoreGraphics() {
    for (const key of this.textures.getTextureKeys()) {
      for (const src of this.textures.get(key).source) if (src.isCanvas) src.update();
    }
    // the scenery layers do not survive the reset: paint them afresh
    this.env?.repaint();
  }
  /** under memory pressure: let go of every texture not needed for what is on screen */
  trimMemory() {
    this.env?.trim();
  }
  /** the painted scenery is still downloading (ms), and whether it has all arrived */
  /** how long the loader has been busy fetching something mid-run (0: idle) */
  private loadBusySince = 0;
  assetsWaiting() {
    if (!this.load.isLoading()) {
      this.loadBusySince = 0;
      return 0;
    }
    this.loadBusySince ||= performance.now();
    return performance.now() - this.loadBusySince;
  }
  assetsReady() {
    return !this.load.isLoading();
  }
  sceneryWaiting() {
    const rocks = this.rocksMissingSince ? performance.now() - this.rocksMissingSince : 0;
    return Math.max(rocks, this.env?.sceneryWaiting() ?? 0);
  }
  sceneryReady() {
    return (this.env?.sceneryReady() ?? true) && !this.rocksMissingSince;
  }
  /** the characters' drawings (and Level 7's rocks) are not all here yet */
  private artMissing() {
    return (
      (!!this.floatsView && !FloatsView.ready(this, this.sim)) ||
      !this.textures.exists(KAGE_RUN.key) || !this.textures.exists(KAGE_MOVES.key) ||
      !this.textures.exists(NINJA_RUN.key) || !this.textures.exists(NINJA_MOVES.key) ||
      (!!this.runOpts.level?.horde && !HordeView.ready(this)) ||
      (!!this.runOpts.level?.bosses?.includes("sensei") && !SenseiView.ready(this))
    );
  }
  /** everything the opening of the level shows is here and drawn: the loading screen can lift */
  levelReady() {
    const giveUp = this.rocksMissingSince && performance.now() - this.rocksMissingSince > 25000;
    return !!giveUp || this.readyFrames >= 3;
  }
  /** the loading screen is up: the scene draws (so it can finish loading) but nothing moves */
  loaderHold = false;
  /** frames drawn in a row, since the run began, with the whole opening scene in place */
  private readyFrames = 0;
  /** Level 7's rocks have been missing since (0: they are all here) */
  private rocksMissingSince = 0;
  /** the rocks are what the run is waiting for (from its very first moment) */
  get waitingForRocks() {
    return this.rocksMissingSince > 0;
  }
  /** Level 6's end of the road: the volcano wall (painted art), its right edge held to the screen's right edge */
  private endWall: Phaser.GameObjects.Image | null = null;
  /** what must burn bright (the obsidian shards, thrown red-hot stone): drawn on the hero's plate, which keeps
   *  its colour, rather than the world's, whose print look dulls it */
  private hotG!: Phaser.GameObjects.Graphics;
  /** Level 6: the lava's red thrown up onto him (his cloak, his blade) */
  private bounce: Phaser.GameObjects.Image | null = null;
  /** the attract mode's fighter */
  private fightPilot = new FightPilot(0.7);
  private enemyView(id: number, cast: CastId) {
    let v = this.enemyViews.get(id);
    if (!v) {
      v = new CharacterView(this, this.worldLayer, cast, this.worldLayer.getIndex(this.actors));
      this.enemyViews.set(id, v);
    }
    return v;
  }
  private bossFlash = 0;
  private bossHidden = false;
  private duelK = 0;
  /** standing duel camera: how far it has settled, and its offset from KAGE towards her */
  private standK = 0;
  /** fight camera: how far it has come in, and the width it frames (world units) */
  private fightK = 0;
  private fightW = 0;
  private standOff = 0;
  private badges: Record<string, Phaser.GameObjects.Text> = {};
  private letterbox: Phaser.GameObjects.Rectangle[] = [];
  private letterK = 0;
  private reveal: { view: BossView; t: number; bg: Phaser.GameObjects.Graphics; maskG: Phaser.GameObjects.Graphics; b: BossState; hero: CharacterView; heroBg: Phaser.GameObjects.Graphics; heroMask: Phaser.GameObjects.Graphics } | null = null;
  /** freeze-frame: the world holds still while the duel panels slam in */
  private freeze = 0;
  private senseiX: number | null = null;
  private senseiStop = 0;
  /** the sensei as illustrated artwork: a giant sitting on his mountain at the end of the road */
  private senseiImg: Phaser.GameObjects.Image | null = null;
  /** the mountain carried on past the artwork's right edge, so it always runs off screen */
  private senseiRidge: Phaser.GameObjects.Graphics | null = null;
  /**
   * The cut panels: a painted panel slams over the screen as his katana goes through someone. Random: each level
   * draws how many it will have (0, 1 or 2, never more), and each katana kill (or katana blow in a duel) has a
   * small chance to be the one, with time between them, so they land unpredictably anywhere in the level.
   */
  private panelsLeft = 0;
  private panelNextOk = 0;
  private panelLast = -1;
  private maybePanel(sim: Sim) {
    if (this.panelsLeft <= 0 || sim.st.t < this.panelNextOk || this.freeze > 0) return;
    if (Math.random() > 0.07) return;
    this.panelsLeft--;
    this.panelNextOk = sim.st.t + 20;
    let i = Math.floor(Math.random() * PANEL_ART.length);
    if (i === this.panelLast) i = (i + 1 + Math.floor(Math.random() * (PANEL_ART.length - 1))) % PANEL_ART.length;
    this.panelLast = i;
    this.freeze = 1.9;
    this.hooks.onEvent({ type: "panel", art: PANEL_ART[i] } as unknown as SimEvent, sim);
  }
  /** opponents still standing between the samurai and the finish line (-1 while the end is not built yet) */
  enemiesLeft() {
    const sim = this.sim, c = sim.course, st = sim.st;
    const fin = c.finishX;
    if (fin === undefined || c.endX < fin) return -1;
    const live = st.enemies.filter((e) => e.phase !== "dead" && e.x > st.player.x - 20 && e.x < fin).length;
    const unspawned = c.enemies.filter((e) => e.id > st.spawnedTo && e.x < fin).length;
    return live + unspawned;
  }
  private glitch: { t: number; x: number; y: number; seed: number } | null = null;
  private showReveal(id: BossId) {
    // bosses with illustrated splash art get the React panels; the world still freezes for them
    if (DUEL_ART_BOSSES.has(id)) {
      this.hideReveal();
      this.freeze = 1.25;
      return;
    }
    this.hideReveal();
    this.freeze = 0;
    const W = this.scale.width, H = this.scale.height;
    const bg = this.add.graphics().setDepth(13);
    this.fgLayer.add(bg);
    const view = new BossView(this, null, id);
    view.container.setDepth(14);
    this.fgLayer.add(view.container);
    const maskG = this.make.graphics({}, false);
    const pts = [{ x: W * 0.52, y: H * 0.1 }, { x: W * 0.97, y: H * 0.06 }, { x: W * 0.95, y: H * 0.6 }, { x: W * 0.5, y: H * 0.64 }];
    maskG.fillStyle(0xffffff).fillPoints(pts, true);
    view.container.setMask(maskG.createGeometryMask());
    const b = newBoss(id, 0);
    b.mode = "chase";
    b.facing = -1;
    // the samurai's own panel, lower left: split screen, the two of them face to face
    const heroBg = this.add.graphics().setDepth(13);
    this.fgLayer.add(heroBg);
    const hero = new CharacterView(this, this.fgLayer, "hero");
    hero.container.setDepth(14);
    const heroMask = this.make.graphics({}, false);
    hero.container.setMask(heroMask.createGeometryMask());
    this.reveal = { view, t: 0, bg, maskG, b, hero, heroBg, heroMask };
    this.freeze = 1.25;
  }
  private hideReveal() {
    if (!this.reveal) return;
    this.reveal.view.destroy();
    this.reveal.bg.destroy();
    this.reveal.maskG.destroy();
    this.reveal.hero.destroy();
    this.reveal.heroBg.destroy();
    this.reveal.heroMask.destroy();
    this.reveal = null;
  }
  private drawReveal(dt: number) {
    const r = this.reveal;
    if (!r) return;
    r.t += dt;
    if (r.t > 2.5) return this.hideReveal();
    const W = this.scale.width, H = this.scale.height;
    const k = Math.min(1, r.t / 0.22) * (r.t > 2.2 ? Math.max(0, 1 - (r.t - 2.2) / 0.3) : 1);
    const off = (1 - k) * W * 0.5;
    const pts = [{ x: W * 0.52 + off, y: H * 0.1 }, { x: W * 0.97 + off, y: H * 0.06 }, { x: W * 0.95 + off, y: H * 0.6 }, { x: W * 0.5 + off, y: H * 0.64 }];
    r.maskG.clear().fillStyle(0xffffff).fillPoints(pts, true);
    const pal = this.env.palette;
    const c1 = Phaser.Display.Color.HexStringToColor(pal.sky[1]).color, c2 = Phaser.Display.Color.HexStringToColor(pal.sky[3]).color;
    r.bg.clear();
    r.bg.fillStyle(c1, 1).fillPoints(pts, true);
    // speed rays behind the boss, in the world's light colour
    const cx = W * 0.74 + off, cy = H * 0.34;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + r.t * 0.4;
      r.bg.fillStyle(c2, 0.55).fillTriangle(cx, cy, cx + Math.cos(a) * W, cy + Math.sin(a) * W, cx + Math.cos(a + 0.09) * W, cy + Math.sin(a + 0.09) * W);
    }
    r.bg.setMask(r.maskG.createGeometryMask());
    // the boss, close up: stepping in, weapon levelled
    const z = (H * 0.6) / 110;
    r.view.zoom = z;
    r.view.update2(r.b, W * 0.8 + off, H * 0.66 + z * 18, this.t, dt, 0xffffff, 0, () => H * 0.66 + z * 18);
    this.uiG.lineStyle(4 * this.dpr, 0x0a0b10, k).strokePoints(pts, true);
    // the samurai's panel slams in from the left a beat later
    const kh = Math.min(1, Math.max(0, (r.t - 0.12) / 0.2)) * (r.t > 2.2 ? Math.max(0, 1 - (r.t - 2.2) / 0.3) : 1);
    const offH = -(1 - kh) * W * 0.5;
    const hp = [{ x: W * 0.03 + offH, y: H * 0.4 }, { x: W * 0.48 + offH, y: H * 0.36 }, { x: W * 0.46 + offH, y: H * 0.9 }, { x: W * 0.05 + offH, y: H * 0.94 }];
    r.heroMask.clear().fillStyle(0xffffff).fillPoints(hp, true);
    const cs = colorScript(pal.key);
    const f1 = Phaser.Display.Color.HexStringToColor(cs.flood[0]).color, f2 = Phaser.Display.Color.HexStringToColor(cs.flood[1]).color;
    r.heroBg.clear().fillStyle(f1, 1).fillPoints(hp, true);
    const hx = W * 0.24 + offH, hy = H * 0.62;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - r.t * 0.3;
      r.heroBg.fillStyle(f2, 0.6).fillTriangle(hx, hy, hx + Math.cos(a) * W, hy + Math.sin(a) * W, hx + Math.cos(a + 0.1) * W, hy + Math.sin(a + 0.1) * W);
    }
    r.heroBg.setMask(r.heroMask.createGeometryMask());
    const zh = (H * 0.5) / 80;
    r.hero.zoom = zh;
    const gy = H * 0.9 + zh * 8;
    r.hero.update({ x: W * 0.22 + offH, y: gy, facing: 1, pose: { ...BASE_POSE, lean: 0.25, crouch: 6, weapon: -0.55, upperF: 55, foreF: 95, thighF: 25, shinF: -10, thighB: -20, shinB: -25 }, legs: "pose", grounded: true, dt, t: this.t, light: 0xffffff, ones: true, groundAt: () => gy });
    this.uiG.lineStyle(4 * this.dpr, 0x0a0b10, kh).strokePoints(hp, true);
  }
  /** screen-space overlay for telegraphs and popups: always crisp, never under the print pass */
  private uiG!: Phaser.GameObjects.Graphics;
  /** world → screen (device pixels) through the gameplay camera */
  /** where the samurai's head is on screen, in CSS pixels (for overlays like thought bubbles) */
  heroHeadScreen() {
    const p = this.sim.st.player;
    const s = this.toScreen(p.x + 4, p.y - 74);
    return { x: s.x / this.dpr, y: s.y / this.dpr };
  }
  /** in the sensei's fight: the top of KAGE's head on screen (CSS pixels), whatever form he is in, in the air or not */
  fightHeadScreen() {
    const f = this.sim.st.fight;
    if (!f) return this.heroHeadScreen();
    const h = 76 * FIG * 1.15 * (f.sx?.form ? 1.3 : 1) + 6;
    const s = this.toScreen(f.k.x, this.groundY(f.k.x) - f.k.air - h);
    return { x: s.x / this.dpr, y: s.y / this.dpr };
  }
  private toScreen(x: number, y: number) {
    const c = this.worldCam;
    const W = this.scale.width, H = this.scale.height;
    const dx = (x - c.midPoint.x) * c.zoom, dy = (y - c.midPoint.y) * c.zoom;
    const rot = (c as unknown as { rotation: number }).rotation ?? 0;
    const cr = Math.cos(rot), sr = Math.sin(rot);
    return { x: W / 2 + dx * cr - dy * sr, y: H / 2 + dx * sr + dy * cr };
  }
  private comic: ComicFX[] = [];
  private impact = 0;
  /** an impact frame: the picture snaps to ink and paper for a beat */
  impactFrame(sec = 0.07) {
    this.impact = Math.max(this.impact, sec);
  }
  /** weak GPUs: drop the print pass (keeps colour, loses dots and ink) */
  disableComic() {
    crumb("turning off the comic print pass (slow phone)");
    if (!this.comic.length) return;
    this.cameras.main.resetPostPipeline();
    this.nearCam.resetPostPipeline();
    this.worldCam.resetPostPipeline();
    this.heroCam.resetPostPipeline();
    this.comic = [];
  }
  private updateComic(dt: number) {
    if (!this.comic.length) return;
    this.impact = Math.max(0, this.impact - dt);
    const d = this.dpr;
    const pal = this.env.palette;
    // the ghost army: its own crimson painting, not the castle's printed night (no purple shadows, no dimming)
    const cs = this.senseiView ? { ...colorScript(pal.key), shadow: "#1a0820", dot: "#2a0a24", hot: "#ff6a5a", distance: "#2a0a24", dim: 0 } : this.hordeView ? { ...colorScript(pal.key), shadow: "#2a0508", dot: "#3a0610", hot: "#ff7a4a", distance: "#3a0a0e", dim: 0 } : colorScript(pal.key);
    const shadow = strToRgb(cs.shadow), dotCol = strToRgb(cs.dot), hot = strToRgb(cs.hot), dist = strToRgb(cs.distance);
    const [far, near, world] = this.comic;
    const fl = this.floodK();
    for (const c of this.comic) {
      c.shadow = shadow; c.dotCol = dotCol; c.hot = hot; c.fadeCol = dist; c.grain = 0.022; c.paper = [1, 0.95, 0.85]; c.inkCol = [0.035, 0.03, 0.07];
      c.floodA = strToRgb(this.flood?.a ?? cs.flood[0]); c.floodB = strToRgb(this.flood?.b ?? cs.flood[1]);
      c.floodMode = this.flood?.mode ?? 0;
      c.floodC = [this.flood?.x ?? 0, this.scale.height - (this.flood?.y ?? 0)];
    }
    // far plate: widest misregistration, takes on the sky's hue, the world's print style at full strength
    // the backdrop recedes: distance melts into the sky's own colour, low contrast, soft line and dot,
    // a hint of colour offset (the subtle depth of a film background); the action plate stays crisp
    const horizon = strToRgb(pal.sky[2]);
    const haze: [number, number, number] = [(horizon[0] + dist[0]) / 2, (horizon[1] + dist[1]) / 2, (horizon[2] + dist[2]) / 2];
    far.fadeCol = haze;
    near.fadeCol = haze;
    Object.assign(far, { dot: 6 * d, halftone: 0.14, ink: 0.18 * (cs.ink ?? 1), inkW: 1.2 * d, mis: 2.2 * d, sat: 0.92 + 0.3 * (1 - (cs.haze ?? 1)), contrast: 0.25 * (1 - (cs.haze ?? 1)), fade: 0.48 * (cs.haze ?? 1), shadeHue: 0.3, hotAmt: 0, hatch: 0, style: cs.style, styleAmt: cs.styleAmt * 0.6, flood: fl });
    // near plate: tighter register, a touch of hue shift
    Object.assign(near, { dot: 5 * d, halftone: 0.2, ink: 0.4 * (cs.ink ?? 1), inkW: 1.2 * d, mis: 1.2 * d, sat: 1.0 + 0.2 * (1 - (cs.haze ?? 1)), contrast: 0.1 + 0.2 * (1 - (cs.haze ?? 1)), fade: 0.22 * (cs.haze ?? 1), shadeHue: 0.3, hotAmt: 0, hatch: 0.1, hatchW: 5 * d, style: cs.style, styleAmt: cs.styleAmt * 0.5, flood: fl });
    if (cs.soft !== undefined) for (const c of [far, near]) { c.halftone *= cs.soft; c.hatch *= cs.soft; c.mis *= 0.6; }
    if (cs.flat) Object.assign(world, { halftone: 0, hatch: 0, hotAmt: 0, mis: 0, shadeHue: 0 });
    // vivid worlds (the Burning Village): the backdrop keeps its full colour, a painting rather than a print
    if (cs.vivid) for (const c of [far, near]) {
      c.sat *= 1 + 0.6 * cs.vivid;
      c.contrast += 0.2 * cs.vivid;
      c.halftone *= 1 - 0.8 * cs.vivid;
      c.hatch *= 1 - cs.vivid;
      c.shadeHue *= 1 - 0.8 * cs.vivid;
      c.fade *= 1 - cs.vivid;
      c.mis *= 1 - 0.6 * cs.vivid;
    }
    // night worlds: the scenery is dulled — darker and greyer — so the fighters read clearly in front of it
    const dim = (cs.dim ?? 0) * (1 - this.memoryK);
    if (dim > 0) {
      const night: [number, number, number] = [0.03, 0.025, 0.08];
      for (const c of [far, near]) {
        const f0 = c.fade;
        const f1 = Math.min(0.85, f0 + dim);
        // blend the haze colour towards night by how much of the fade is the dimming
        const w = (f1 - f0) / Math.max(0.001, f1);
        c.fadeCol = [c.fadeCol[0] * (1 - w) + night[0] * w, c.fadeCol[1] * (1 - w) + night[1] * w, c.fadeCol[2] * (1 - w) + night[2] * w];
        c.fade = f1;
        c.sat *= 1 - dim * 0.55;
        c.hotAmt *= 1 - dim;
      }
    }
    if (this.memoryK > 0) {
      const m = this.memoryK;
      Object.assign(near, { fade: near.fade * (1 - m), ink: near.ink * (1 - 0.7 * m), halftone: near.halftone * (1 - 0.6 * m), hatch: near.hatch * (1 - m), sat: near.sat * (1 - m), contrast: near.contrast * (1 - m), mis: near.mis * (1 - 0.5 * m), styleAmt: near.styleAmt * (1 - m), shadeHue: near.shadeHue * (1 - m) });
    }
    // the Valley of the Dead: the colour drains out of everything and the distance sinks into dark fog
    // (the colour comes back while the sky of eyes is up, so its red reads)
    const vk = this.runOpts.level?.wind ? this.mountain.valleyK * (1 - 0.9 * this.mountain.spiritK) : 0;
    if (vk > 0) {
      const murk: [number, number, number] = [0.12, 0.135, 0.17];
      for (const [c, amt] of [[far, 0.62], [near, 0.32]] as const) {
        const f0 = c.fade, f1 = Math.min(0.9, f0 + amt * vk);
        const w = (f1 - f0) / Math.max(0.001, f1);
        c.fadeCol = [c.fadeCol[0] * (1 - w) + murk[0] * w, c.fadeCol[1] * (1 - w) + murk[1] * w, c.fadeCol[2] * (1 - w) + murk[2] * w];
        c.fade = f1;
        c.sat *= 1 - 0.8 * vk;
        c.hotAmt *= 1 - vk;
      }
    }
    // gameplay plate: crisp register, hot terminator bands and hatching on the cast, light dots
    Object.assign(world, { dot: 4 * d, halftone: 0.22, ink: 0.9, inkW: 1.1 * d, mis: 0.35 * d, sat: 1.22, contrast: 0.32, fade: 0, shadeHue: 0.35, hotAmt: 0.55, hatch: 0.55, hatchW: 4 * d, style: 0, styleAmt: 0, flood: 0 });
    // the volcano is painted, not printed: the ground's ink, dots and hatching only where they help
    if (pal.key === "volcano") Object.assign(world, { ink: 0.45, halftone: 0.08, hatch: 0.2 });
    // the Spirit Realm's rocks are paintings too: no heavy ink or dots on them, only a light touch
    if (pal.key === "spirit" || this.painted) Object.assign(world, { ink: 0.25, halftone: 0.03, hatch: 0.06, sat: 1.04, contrast: 0.12, hotAmt: 0.15, shadeHue: 0.1 });
    // the Gravekeeper's arena is a painting as well (its stone keeps its own purple, no printed cyan light on it)
    if (this.graveGround) Object.assign(world, { ink: 0.2, halftone: 0.02, hatch: 0.04, sat: 1.02, contrast: 0.08, hotAmt: 0.04, shadeHue: 0.04 });
    // Level 6's backdrop is a painting: no print effects (ink, dots, hatching, misregistration) over it
    if (panoFor(pal.key) || this.painted) for (const c of [far, near]) Object.assign(c, { ink: 0, halftone: 0, hatch: 0, mis: 0, styleAmt: 0, fade: 0, sat: 1, contrast: 0, shadeHue: 0 });
    // KAGE's plate: the illustration keeps its own line and colour; a light print touch ties him in
    const hero = this.comic[3];
    if (hero) Object.assign(hero, { dot: 4 * d, halftone: 0.1, ink: 0.22, inkW: 1 * d, mis: 0.35 * d, sat: 1.08, contrast: 0.1, fade: 0, shadeHue: 0.1, hotAmt: 0.12, hatch: 0, hatchW: 4 * d, style: 0, styleAmt: 0, flood: fl });
    // a light wash (10%) of the painting's own colour over everyone in the action, Kage and his opponents (and
    // the ground and rocks they stand on): they stand in that world's light instead of on top of it. The colour
    // eases as the painting scrolls, so it never jumps.
    // (the ghost army: the battlefield's crimson)
    const avg = this.senseiView ? ([0.36, 0.1, 0.3] as [number, number, number]) : this.hordeView ? ([0.42, 0.07, 0.09] as [number, number, number]) : this.env.pano?.averageColor(this.scale.width);
    if (avg) {
      const k = Math.min(1, dt * 2);
      this.washCol = this.washCol ? [this.washCol[0] + (avg[0] - this.washCol[0]) * k, this.washCol[1] + (avg[1] - this.washCol[1]) * k, this.washCol[2] + (avg[2] - this.washCol[2]) * k] : avg;
      for (const c of [world, hero]) if (c) {
        c.fadeCol = [this.washCol[0], this.washCol[1], this.washCol[2]];
        c.fade = Math.max(c.fade, 0.1);
      }
    }
    // the characters (Kage and his opponents) stand in their world's light: a 15% wash of the painting's colour
    // on screen, made into a light of that hue (brightened, a little richer) rather than its average murk, which
    // would only grey them. Level 3, the moonlit forest, keeps its own chosen night blue.
    if (hero && this.washCol) {
      if (this.runOpts.level && levelPalette(this.runOpts.level) === "village-dusk") hero.fadeCol = [0.16, 0.3, 0.68];
      else hero.fadeCol = KageScene.lightOf(this.washCol);
      hero.fade = Math.max(hero.fade, 0.15);
    }
    // Level 10, the blood-moon field (the art direction): everyone stands in the moon's light. The characters get a
    // strong crimson-violet grade (no clean "pasted" colour left on them), their shadow side sinks into the night's
    // violet, and the moon catches their edges in red (the hot band); the painted world behind is pushed back a
    // touch darker and cooler, so the fighters read in front of it. (Shadows on the water and the mist at their feet
    // are drawn by the view.)
    if (this.senseiView) {
      const moon: [number, number, number] = [0.62, 0.16, 0.3];
      for (const c of [world, hero]) if (c) Object.assign(c, { fadeCol: moon, fade: c === hero ? 0.24 : 0.18, sat: 0.9, contrast: 0.16, shadeHue: 0.32, hot: [1, 0.32, 0.26], hotAmt: c === hero ? 0.42 : 0.2, shadow: [0.12, 0.03, 0.14] });
      for (const c of [far, near]) Object.assign(c, { fadeCol: [0.1, 0.03, 0.12], fade: c === far ? 0.16 : 0.1 });
    }
    if (vk > 0) {
      world.sat *= 1 - 0.6 * vk;
      world.hotAmt *= 1 - vk;
      if (hero) hero.sat *= 1 - 0.35 * vk;
    }
    const imp = this.impact > 0 ? 1 : 0;
    for (const c of this.comic) c.impact = imp;
  }
  /**
   * A memory: the backdrop gives way to a remembered scene (fades in, holds, fades back),
   * while the run carries on in front of it.
   */
  private memory: { img: Phaser.GameObjects.Image; t: number; hold: number } | null = null;
  private memoryK = 0;
  /** called once a memory has fully faded back */
  onMemoryEnd: (() => void) | null = null;
  showMemory(key: string, url: string, hold = 5) {
    const start = () => {
      this.memory?.img.destroy();
      const img = this.add.image(0, 0, key).setOrigin(0.5).setDepth(50).setAlpha(0);
      this.bgNearLayer.add(img);
      this.memory = { img, t: 0, hold };
    };
    if (this.textures.exists(key)) return start();
    this.load.image(key, url);
    this.load.once(Phaser.Loader.Events.COMPLETE, start);
    this.load.start();
  }
  /** fetch a memory's image ahead of time */
  preloadMemory(key: string, url: string) {
    if (this.textures.exists(key)) return;
    this.load.image(key, url);
    this.load.start();
  }
  private updateMemory(dt: number) {
    const m = this.memory;
    if (!m) return;
    m.t += dt;
    const FADE = 1.4;
    const k = m.t < FADE ? m.t / FADE : m.t < FADE + m.hold ? 1 : Math.max(0, 1 - (m.t - FADE - m.hold) / FADE);
    const e = k * k * (3 - 2 * k);
    this.memoryK = e;
    // the remembered scene fills the sky above the street (the ground covers the rest),
    // framed on the two faces; a slow push-in while it is remembered
    const W = this.scale.width;
    const gy = Math.max(80, this.toScreen(this.sim.st.player.x, this.camY).y + 6);
    const push = 1.02 + 0.04 * Math.min(1, m.t / (m.hold + 2 * FADE));
    // landscape: the sky is a thin strip, so the image covers the screen from the top and the
    // street hides its lower part (the faces sit high in the picture); portrait: it fills the sky
    const H = this.scale.height, wide = W > H;
    const sc = Math.max(W / m.img.width, (wide ? H : gy) / m.img.height) * push;
    const dw = m.img.width * sc, dh = m.img.height * sc;
    const focusX = 0.54;
    const cx = Math.min(dw / 2, Math.max(W - dw / 2, W / 2 + (0.5 - focusX) * dw));
    m.img.setPosition(cx, wide ? dh / 2 - dh * 0.02 : gy - dh / 2).setScale(sc).setAlpha(e);
    if (m.t > m.hold + 2 * FADE) {
      m.img.destroy();
      this.memory = null;
      this.memoryK = 0;
      this.onMemoryEnd?.();
    }
  }
  dropMemory() {
    this.memory?.img.destroy();
    this.memory = null;
    this.memoryK = 0;
  }
  /**
   * The old sensei at the top of the temple road: a silhouette under the last torii gate,
   * stooped but planted, a sheathed katana at his hip, sweeping leaves until KAGE arrives;
   * then he stops, straightens and faces him.
   */
  private drawSensei(g: Phaser.GameObjects.Graphics, dt: number) {
    const x = this.senseiX!, gy = this.groundY(x), p = this.sim.st.player;
    const near = Math.max(0, Math.min(1, 1 - (x - p.x - 70) / 160));
    this.senseiStop += ((near > 0.6 ? 1 : 0) - this.senseiStop) * Math.min(1, dt * 2.5);
    const C = CharacterView.silhouette ? CharacterView.SIL : 0x14100e;
    // a touch larger than life, so his sheathed sword reads at a glance
    g.save();
    g.translateCanvas(x, gy);
    g.scaleCanvas(1.25, 1.25);
    g.translateCanvas(-x, -gy);
    g.fillStyle(C, 1);
    // the last torii gate behind him
    const tx = x + 20, th = 190, tw = 150;
    g.fillRect(tx - tw / 2, gy - th, 9, th);
    g.fillRect(tx + tw / 2 - 9, gy - th, 9, th);
    g.fillRect(tx - tw / 2 - 8, gy - th * 0.78, tw + 16, 8);
    g.fillPoints([{ x: tx - tw / 2 - 26, y: gy - th + 2 }, { x: tx + tw / 2 + 26, y: gy - th + 2 }, { x: tx + tw / 2 + 14, y: gy - th - 12 }, { x: tx - tw / 2 - 14, y: gy - th - 12 }], true);
    g.fillRect(tx - 4, gy - th, 8, th * 0.22);
    // the old man faces left, towards KAGE
    const f = -1;
    const stoop = 0.22 * (1 - this.senseiStop * 0.55);
    const hip = { x: x, y: gy - 30 };
    const sh = { x: x + f * 12 * stoop * 2, y: gy - 58 + stoop * 8 };
    // robe: a long hakama to the ground, wide at the hem
    g.fillPoints([{ x: hip.x - 11, y: hip.y - 2 }, { x: hip.x + 11, y: hip.y - 2 }, { x: hip.x + 16, y: gy }, { x: hip.x - 15, y: gy }], true);
    // torso and wide sleeves
    g.fillPoints([{ x: hip.x - 10, y: hip.y }, { x: hip.x + 10, y: hip.y }, { x: sh.x + 10, y: sh.y }, { x: sh.x - 11, y: sh.y + 2 }], true);
    g.fillPoints([{ x: sh.x - 9, y: sh.y + 1 }, { x: sh.x + f * 16, y: sh.y + 14 }, { x: sh.x + f * 12, y: sh.y + 26 }, { x: sh.x - 2, y: sh.y + 20 }], true);
    // head: bowed with age, a topknot, a thin beard
    const hd = { x: sh.x + f * 6, y: sh.y - 9 };
    g.fillEllipse(hd.x, hd.y, 13, 14);
    g.fillEllipse(hd.x - f * 3, hd.y - 8, 6, 6);
    g.fillTriangle(hd.x + f * 3, hd.y + 3, hd.x + f * 6, hd.y + 4, hd.x + f * 3, hd.y + 16);
    // the sheathed katana at his hip, angled back, the hilt forward
    const sa = -0.38;
    const sx0 = hip.x + f * -6, sy0 = hip.y + 2;
    g.lineStyle(4, C, 1).lineBetween(sx0 + Math.cos(sa) * 8 * f, sy0 + Math.sin(sa) * 8, sx0 - Math.cos(sa) * 46 * f, sy0 - Math.sin(sa) * 46 + 14);
    g.lineStyle(3, C, 1).lineBetween(sx0 + Math.cos(sa) * 8 * f, sy0 + Math.sin(sa) * 8, sx0 + Math.cos(sa) * 22 * f, sy0 + Math.sin(sa) * 22 - 4);
    g.fillEllipse(sx0 + Math.cos(sa) * 9 * f, sy0 + Math.sin(sa) * 9 - 1, 3, 8);
    g.restore();
  }

  private makeHeroSprite() {
    if (this.heroSprite || !HeroSprite.ready(this) || !this.heroLayer) return;
    this.heroSprite = new HeroSprite(this, this.heroLayer);
    this.heroSprite.teleport(this.sim?.st.player.x ?? 0);
  }

  /** a colour flood: the scenery drops away into flat colour for a beat */
  private flood: { t: number; dur: number; mode: number; x: number; y: number; a?: string; b?: string } | null = null;
  private lastKillFlash = -9;
  /** a secondary weapon in use (for his drawings): which, and since when */
  private armsUse: { kind: string; t0: number } | null = null;
  private lastFlood = -9;
  floodFrame(dur: number, mode: 0 | 1, x: number, y: number, a?: string, b?: string) {
    this.flood = { t: 0, dur, mode, x, y, a, b };
  }
  private floodK() {
    const f = this.flood;
    if (!f) return 0;
    if (f.t >= f.dur) { this.flood = null; return 0; }
    // snaps in, holds, snaps out (stepped, like a held drawing)
    return f.t < 0.05 ? 0.6 : f.t > f.dur - 0.08 ? 0.5 : 1;
  }
  private bigSlash = 0;
  private t = 0;
  private camX = 0;
  /** Level 7's floating rocks (null on every other level) */
  private floatsView: FloatsView | null = null;
  /** the light wash over the action: the painting's average colour on screen, eased */
  private washCol: [number, number, number] | null = null;
  /** and its mist */
  private spiritMist: SpiritMist | null = null;
  /** the boss's rock (a painted image on the backdrop's layer) */
  private perch: Phaser.GameObjects.Image | null = null;
  private camY = 0;
  private viewW = 600;
  private zoom = 1;
  private playerFrac = 0.22;
  private baseViewW = 1000;
  private feetFrac = 0.56;
  private shake = 0;
  private lead = 0;
  private dpr = 1;

  constructor() {
    super("kage");
  }

  init(data: { hooks: SceneHooks; dpr: number; startStage?: number }) {
    this.hooks = data.hooks;
    this.dpr = data.dpr;
    this.startStage = data.startStage ?? 0;
  }

  create() {
    this.bgLayer = this.add.layer();
    this.bgNearLayer = this.add.layer();
    this.backLayer = this.add.layer();
    this.worldLayer = this.add.layer();
    this.heroLayer = this.add.layer();
    this.fgLayer = this.add.layer();
    const W = this.scale.width, H = this.scale.height;
    const bgCam = this.cameras.main;
    // the backdrop prints on two plates so its misregistration can widen with distance
    this.nearCam = this.cameras.add(0, 0, W, H);
    this.worldCam = this.cameras.add(0, 0, W, H);
    this.heroCam = this.cameras.add(0, 0, W, H);
    this.fgCam = this.cameras.add(0, 0, W, H);
    bgCam.ignore([this.bgNearLayer, this.worldLayer, this.fgLayer, this.heroLayer, this.backLayer]);
    this.nearCam.ignore([this.bgLayer, this.worldLayer, this.fgLayer, this.heroLayer]);
    this.heroCam.ignore([this.bgLayer, this.bgNearLayer, this.worldLayer, this.fgLayer, this.backLayer]);
    // the print pass (WebGL only; the canvas renderer simply shows clean colour)
    if (this.renderer.type === Phaser.WEBGL && new URLSearchParams(window.location.search).get("flat") !== "1") {
      const r = this.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
      if (!r.pipelines.getPostPipeline("ComicFX")) r.pipelines.addPostPipeline("ComicFX", ComicFX);
      bgCam.setPostPipeline(ComicFX);
      this.nearCam.setPostPipeline(ComicFX);
      this.worldCam.setPostPipeline(ComicFX);
      this.heroCam.setPostPipeline(ComicFX);
      this.comic = [bgCam, this.nearCam, this.worldCam, this.heroCam].map((c) => c.getPostPipeline(ComicFX) as ComicFX);
    }
    this.worldCam.ignore([this.bgLayer, this.bgNearLayer, this.fgLayer, this.heroLayer, this.backLayer]);
    this.fgCam.ignore([this.bgLayer, this.bgNearLayer, this.worldLayer, this.heroLayer, this.backLayer]);

    this.actors = this.add.graphics();
    this.fx = this.add.graphics();
    // (behind everything in the world: the end-of-road rock formation, behind the terrain)
    this.endG = this.add.graphics();
    this.worldLayer.add([this.endG, this.actors, this.fx]);
    this.bounce = null;
    this.endWall = null;
    this.hotG = this.add.graphics();
    this.heroLayer.add(this.hotG);

    this.env = new EnvironmentDirector(this, this.bgLayer, this.fgLayer, this.bgNearLayer);
    this.mountain = new MountainFX(this, this.bgNearLayer, this.fgLayer);
    this.heroView = new CharacterView(this, this.worldLayer, "hero", this.worldLayer.getIndex(this.fx));
    loadHeroArt(this, () => this.makeHeroSprite());
    loadNinjaArt(this);
    loadKniferArt(this);
    loadObstacleArt(this);
    this.makeHeroSprite();
    this.flash = this.add.rectangle(0, 0, W, H, 0xffffff, 0).setOrigin(0).setDepth(10);
    this.uiG = this.add.graphics().setDepth(15);
    this.fgLayer.add(this.uiG);
    this.fgLayer.add(this.flash);

    for (let i = 0; i < 6; i++) {
      const tx = this.add.text(0, 0, "", { fontFamily: "'Titan One', 'Shippori Mincho', sans-serif", fontSize: "20px", color: "#fff6dc", stroke: "#0a0b10", strokeThickness: 5, shadow: { offsetX: 2, offsetY: 2, color: "#ff2a8a", fill: true } }).setOrigin(0.5).setAlpha(0);
      this.fgLayer.add(tx.setDepth(16));
      this.popups.push({ text: tx, life: 0, x: 0, y: 0 });
    }

    // hand-lettered sound effects, set into the world
    for (let i = 0; i < 6; i++) {
      const tx = this.add.text(0, 0, "", { fontFamily: "'Titan One', 'Shippori Mincho', sans-serif", fontSize: "40px", color: "#ffd21e", stroke: "#0a0b10", strokeThickness: 8, shadow: { offsetX: 4, offsetY: 4, color: "#ff2a8a", fill: true, stroke: true } }).setOrigin(0.5).setAlpha(0);
      this.fgLayer.add(tx.setDepth(14));
      this.sfxText.push({ text: tx, life: 0, x: 0, y: 0, rot: 0, max: 0.5 });
    }
    for (const [k, ch] of Object.entries({ slash: "SLASH!", jump: "JUMP!", sprint: "SPRINT!", dodge: "DODGE!", open: "STRIKE!", ready: "READY" })) {
      const tx = this.add.text(0, 0, ch, { fontFamily: "'Titan One', 'Shippori Mincho', sans-serif", fontSize: "21px", color: "#ffffff", stroke: "#0a0b10", strokeThickness: 4 }).setOrigin(0.5).setVisible(false);
      this.fgLayer.add(tx.setDepth(16));
      this.badges[k] = tx;
    }
    for (let i = 0; i < 2; i++) {
      const r = this.add.rectangle(0, 0, 10, 10, 0x05060a, 1).setOrigin(0).setDepth(20).setVisible(false);
      this.fgLayer.add(r);
      this.letterbox.push(r);
    }
    this.scale.on("resize", this.layout, this);
    this.newRun(randomSeed(), false);
    this.layout();
  }

  // ───────────────────────────── runs
  private debugRig = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("rig") === "1";
  private fastTest = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("fast") === "1";
  /** test hook: begin at a later stage (?stage=N) */
  startStage = 0;

  /** the stage this run's course began at (a milestone when continuing) */
  private runStage = 0;

  /** an endless run: the Nightmare */
  private nightmare = false;
  /** the current run's makeup (reused by restarts and continues) */
  runOpts: RunOpts = { setup: endlessSetup(), sim: { weapon: "knives", weaponFromStage: 1 }, endless: true };
  /** the palette a stage index shows in this run */
  palOf(stage: number): Palette {
    const ks = this.runOpts.setup.palettes;
    const i = Math.max(0, stage);
    // the Nightmare: one dark charred ground under its painting, whichever stage (the burning village's own)
    if (this.nightmare) return paletteByKey("village-fire");
    return paletteByKey(this.runOpts.endless ? ks[i % ks.length] : ks[Math.min(i, ks.length - 1)]);
  }

  newRun(seed: number, run: boolean, demo = false, cp?: Checkpoint, opts?: RunOpts) {
    this.readyFrames = 0;
    if (opts) this.runOpts = opts;
    // the endless run is the Nightmare: its own painting behind every world (not the attract scene behind the menus)
    this.nightmare = this.runOpts.endless && run && !demo;
    setNightmare(this.nightmare);
    if (this.flash) this.layout();
    // the burning village's own opponents (only fetched for it)
    if (this.burning) loadFireArt(this);
    // the Nightmare: everyone from across the levels
    if (this.runOpts.endless && run && !demo) {
      loadFireArt(this);
      loadArcherArt(this);
      loadGolemArt(this);
      loadGiantFoes(this);
    }
    this.rockFx.clear();
    CharacterView.silhouette = !!this.runOpts.level?.silhouette;
    // a new level keeps nothing that belongs only to another one: other bosses' artwork and painted
    // rigs go (scenery, ground and flames are freed as their worlds are left behind)
    this.dropBoss();
    // one level's own pictures are freed when another level starts (the sensei's mountain, the spirit, archers)
    const lv = this.runOpts.level;
    this.senseiImg?.destroy();
    this.senseiImg = null;
    // the end of the last level's road (Level 6's cave wall, the lava's red on him) stays with that level
    this.endWall?.destroy();
    this.endWall = null;
    this.bounce?.destroy();
    this.bounce = null;
    if (lv?.epilogue?.who !== "sensei") freeTexture(this.textures, "sensei-mountain");
    if (!lv?.wind) {
      freeTexture(this.textures, "mountain-spirit");
      freeTexture(this.textures, "archer");
      freeTexture(this.textures, ARROW_ART.key);
    }
    crumb(`level ${lv?.n ?? 0} start · ${this.textures.getTextureKeys().length} tex`);
    if (this.runOpts.level?.epilogue?.who === "sensei" && !this.textures.exists("sensei-mountain")) {
      this.load.image("sensei-mountain", "art/sensei-mountain2.webp");
      this.load.start();
    }
    const bosses = this.runOpts.level?.bosses ?? [];
    loadBossArt(this, bosses);
    if (bosses.includes("gravekeeper")) {
      loadGraveArt(this);
      loadSkyEyes(this);
    }
    for (const id of Object.keys(BOSSES) as BossId[]) if (!bosses.includes(id)) CharacterView.forget(this, id as Parameters<typeof CharacterView.forget>[1]);
    // paint the level's bosses now, not the instant they leap in (a long stall on phones)
    for (const id of this.runOpts.level?.bosses ?? []) CharacterView.parts(this, (id === "gravekeeper" || id === "sensei" ? "crimson-ronin" : id) as CastId);
    // and the foot soldiers' rigs too: painted mid-run (15 canvases at once, the moment the first knife
    // thrower appeared) they were a stall, and on an iPhone already near its memory limit, a crash
    for (const id of ["bandit", "shinobi", "monk"] as CastId[]) CharacterView.parts(this, id);
    this.senseiX = null;
    this.senseiRidge?.destroy();
    this.senseiRidge = null;
    const stage = cp?.stage ?? (this.runOpts.endless ? this.startStage : 0);
    this.runStage = stage;
    const { sim, gen } = createRun(seed, stage, this.runOpts.setup.plan);
    sim.configure(this.runOpts.sim);
    if (cp) {
      Object.assign(sim.st, {
        points: cp.points, kills: cp.kills, bestCombo: cp.bestCombo, sprintBonus: cp.sprintBonus,
        baseDistance: cp.distance, stagesCleared: cp.stagesCleared, combo: 0,
      });
    }
    this.runId++;
    this.sim = sim;
    this.gen = gen;
    this.running = run;
    this.demo = demo;
    this.pilot = demo || (run && /[?&]autopilot=1/.test(window.location.search)) ? (sim.course.floats.length ? (new FloatPilot(0) as unknown as AutoPilot) : new AutoPilot(0)) : null;
    this.duelPilot = demo && sim.st.duel ? new DuelPilot(0.02, true) : null;
    this.completeSent = false;
    this.completeT = 0;
    this.dropBoss();
    this.hideReveal();
    this.freeze = 0;
    {
      const r = Math.random();
      this.panelsLeft = r < 0.25 ? 0 : r < 0.65 ? 1 : 2;
      this.panelNextOk = 6;
    }
    this.dropMemory();
    for (const v of this.enemyViews.values()) v.destroy();
    this.enemyViews.clear();
    for (const n of this.ninjaSprites.values()) n.destroy();
    this.ninjaSprites.clear();
    for (const n of this.archerSprites.values()) n.destroy();
    this.archerSprites.clear();
    for (const n of this.kniferSprites.values()) n.destroy();
    this.kniferSprites.clear();
    for (const n of this.torchSprites.values()) n.destroy();
    this.torchSprites.clear();
    for (const n of this.giantFoes.values()) n.destroy();
    this.giantFoes.clear();
    for (const n of this.throwerSprites.values()) n.destroy();
    this.throwerSprites.clear();
    for (const n of this.golemSprites.values()) n.destroy();
    this.golemSprites.clear();
    this.mountain.reset(this.runOpts.level);
    this.standK = 0;
    this.standOff = 0;
    // (a level that opens on the duel opens on the whole arena, not the runner's close view)
    const opensOnDuel = !!this.runOpts.sim.standStart && !!this.runOpts.sim.fight;
    this.fightK = opensOnDuel ? 1 : 0;
    this.fightW = opensOnDuel ? (this.runOpts.level?.bosses?.includes("sensei") ? SENSEI.half * 2 + 90 : GRAVE.half * 2 + 110) : 0;
    if (opensOnDuel) this.layout();
    if (this.runOpts.level?.wind) loadArcherArt(this);
    // the Old Village: its last opponent is an archer, in the ending page's colours
    if (this.runOpts.level?.n === 2) loadArcherArt(this, true);
    if (this.runOpts.level?.world === "volcano") {
      loadGolemArt(this);
      // the next level is the Spirit Realm: its rocks come down in the background now
      new Image().src = "art/level7_open.webp";
      FloatsView.prefetch([...new Set([...SPIRIT_FLOATS.map((f) => f.rock), ...SPIRIT_DECOR.map((d) => d.rock)])]);
    }
    { const lv = this.runOpts.level; const pk = lv ? levelPalette(lv) : ""; const ps = pk ? panoFor(pk) : this.runOpts.endless && run && !demo ? NIGHTMARE : null; if (ps) PanoStrip.preload(this, ps); if (ps === NIGHTMARE) { preloadNightmareGround(this); this.load.start(); } }
    if (this.runOpts.level?.world === "volcano" && this.runOpts.level?.outro && !this.textures.exists("endwall")) {
      this.load.image("endwall", "art/level6-endwall-v1.webp");
      this.load.start();
    }
    // Level 8: the ghost army's own painting, ground and warriors (the world's own scenery stays hidden behind them)
    this.hordeView?.destroy();
    this.hordeView = null;
    const horde = !!this.runOpts.level?.horde;
    if (horde) {
      HordeView.load(this);
      this.hordeView = new HordeView(this, this.heroLayer, this.backLayer, this.worldLayer);
    } else HordeView.free(this);
    // Level 10: the blood-moon grave field
    this.senseiView?.destroy();
    this.senseiView = null;
    const l10 = !!this.runOpts.level?.bosses?.includes("sensei");
    if (l10) {
      SenseiView.load(this);
      this.senseiView = new SenseiView(this, this.heroLayer, this.backLayer, this.worldLayer);
    } else SenseiView.free(this);
    this.bgLayer.setVisible(!horde && !l10);
    this.bgNearLayer.setVisible(!horde && !l10);
    this.env.hidden = horde || l10;
    this.floatsView?.destroy();
    this.floatsView = null;
    this.spiritMist?.destroy();
    this.spiritMist = null;
    if (sim.course.floats.length) {
      FloatsView.preload(this, sim);
      this.floatsView = new FloatsView(this, this.worldLayer);
      this.spiritMist = new SpiritMist(this, this.bgNearLayer, this.fgLayer);
    }
    this.heroView?.teleport(sim.st.player.x);
    this.heroSprite?.teleport(sim.st.player.x);
    this.paused = false;
    this.acc = 0;
    this.prevPos = [];
    this.slowmo = 0;
    this.overSent = false;
    this.particles = [];
    this.trail = [];
    this.anim = { phase: 0, swordOut: 0 };
    for (const id of [...this.terrain.keys()]) this.dropTerrain(id);
    this.graveGround?.destroy();
    this.graveUnder?.destroy();
    this.graveGround = this.graveUnder = null;
    this.skyEyes?.destroy();
    this.skyEyes = null;
    for (const o of this.obstacleSprites.values()) o.destroy();
    this.obstacleSprites.clear();
    this.camX = sim.st.player.x;
    this.camY = sim.st.player.y;
    this.stageStart.clear();
    this.env.resolve = (i) => this.palOf(i);
    this.env.reset(sim.st.stage);
  }

  /** Test hook (demo runs only): play the next `sec` seconds instantly, autopilot at the controls. */
  warp(sec: number) {
    const sim = this.sim;
    if (!this.pilot) return;
    const end = sim.st.t + sec;
    let guard = 0;
    while (sim.st.t < end && !sim.st.over && !sim.st.complete && guard++ < 2e6) {
      // stops that wait on their panels: release them at once
      if (sim.st.rest >= 0 && sim.st.speed === 0 && sim.st.restGo !== sim.st.rest) sim.releaseRest(sim.st.rest);
      this.gen.pump(sim.course, sim.st.player.x + 4200, 3);
      const fi = sim.st.fight;
      const inp = fi ? { jump: false, slash: false, ...this.fightPilot.input(fi, 7) } : this.duelPilot && sim.st.duel?.boss ? this.duelPilot.input(sim) : this.pilot.input(sim);
      sim.step(inp);
      for (const e of sim.events) if (e.type === "pickup" || e.type === "bossEnter" || e.type === "stage") this.onSimEvent(e);
      sim.events.length = 0;
    }
    this.particles = [];
    this.capturePrev(sim);
  }

  /** held sprint input (touch or keyboard) */
  sprintHeld = false;

  press(action: "jump" | "slash" | "throw" | "heavy" | "kick") {
    if (action === "jump") this.input0.jump = true;
    else if (action === "throw") this.input0.throw = true;
    else if (action === "heavy") this.input0.heavy = true;
    else if (action === "kick") this.input0.kick = true;
    else this.input0.slash = true;
  }
  /** the attract mode (and tests) at the ghost army: cuts whatever is in reach, throws a weapon into a crowd */
  private hordePilot(sim: Sim) {
    const st = sim.st, h = st.horde!, px = st.player.x;
    const inp: SimInput = { jump: false, slash: false };
    if (h.ghosts.some((g) => g.st !== "die" && g.x - GHOST[g.type].half <= px + HORDE.reach) && st.player.slashCd <= 0) inp.slash = true;
    if (h.ghosts.filter((g) => g.st !== "die" && g.x - px < 420).length >= 3 && Math.random() < 0.02) {
      const i = h.arms.findIndex((w) => w.charges > 0 && w.cd <= 0 && w.lock <= 0 && !w.chain);
      if (i >= 0) inp.arm = i;
    }
    return inp;
  }
  /** the ghost army: a weapon from his row */
  pressArm(i: number) {
    this.input0.arm = i;
    // (in a fight the row's buttons are its throw: that weapon goes in his hand and is used)
    if (this.sim?.st.fight) this.input0.throw = true;
  }
  /** the fight pad's held directions and crouch */

  // ───────────────────────────── layout
  private layout() {
    const W = this.scale.width, H = this.scale.height;
    const landscape = W > H;
    // portrait still shows ≥ 510 units ahead, more than any enemy's trigger range
    this.baseViewW = landscape ? 1000 : 640;
    this.viewW = this.baseViewW * (1 - 0.12 * this.duelK);
    // a fight: the camera comes in close on the two fighters (out a little when they are far apart)
    if (this.fightW > 0) this.viewW = this.viewW + (this.fightW - this.viewW) * this.fightK;
    this.playerFrac = landscape ? 0.25 : 0.2;
    // the path sits low enough that the sky gets the room, high enough to stay clear of the thumb controls
    // portrait: a little lower than it was (0.65), never closer than 44 px to the top of the controls (the weapon
    // button's top sits about 175 px above the screen's bottom), and never lower than 70% of the screen
    const cssH = H / (this.dpr || 1);
    // further into the game the path sits gradually lower (more sky), as the buttons grow smaller and quieter
    const k = this.nightmare ? uiProgress(0) : uiProgress(this.runOpts?.level?.n ?? 1);
    // (the endless run: its row of weapons sits over the buttons; the path stays above it)
    const ctlTop = this.nightmare ? 22 + 118 * buttonScale(k) + 50 + 8 : 175 * buttonScale(k), gap = this.nightmare ? 30 : 44 - 30 * k;
    this.feetFrac = landscape ? 0.66 + 0.08 * k : Math.max(0.65, Math.min(0.7 + 0.12 * k, 1 - (ctlTop + gap) / cssH));
    // (the Gravekeeper's arena: the ground lower, down to just above the controls; the fighters stand above it)
    // (the Gravekeeper's arena: his ground stands clear above the row of weapons over the buttons)
    if (!landscape && this.runOpts?.level?.bosses?.includes("gravekeeper")) this.feetFrac = Math.min(0.7, 1 - (22 + 118 * buttonScale(k) + 66 + 34) / cssH);
    else if (!landscape && this.runOpts?.level?.bosses?.includes("sensei")) this.feetFrac = Math.max(this.feetFrac, Math.max(0.68, Math.min(0.76 + 0.06 * k, 1 - (ctlTop + 10) / cssH)));
    this.zoom = W / this.viewW;
    this.cameras.main.setSize(W, H);
    this.nearCam.setSize(W, H);
    this.worldCam.setSize(W, H).setZoom(this.zoom);
    this.heroCam.setSize(W, H).setZoom(this.zoom);
    this.fgCam.setSize(W, H);
    this.flash.setSize(W, H);
  }

  // ───────────────────────────── environment
  /** Backdrop scale: follows the world zoom, but never taller than the screen allows (landscape). */
  private get bgScale() {
    return Math.min(this.zoom, this.scale.height / 1150);
  }

  /** the temple road's sunset: from cream-gold, through red at the ambush, to dark deep red at the end */
  /** a colour made into a light of the same hue: value lifted to at least 0.68, saturation a touch richer */
  private static lightOf([r, g, b]: [number, number, number]): [number, number, number] {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx <= 0.001) return [0.68, 0.68, 0.72];
    const v = Math.max(0.68, mx), sat = Math.min(0.85, ((mx - mn) / mx) * 1.3);
    // rebuild from the hue: scale the colour so its brightest channel is v, then set its saturation
    const k = v / mx;
    const c = [r * k, g * k, b * k];
    const grey = v * (1 - sat);
    const cs = c.map((x) => grey + ((x - (v - (v - mn * k))) / Math.max(0.001, v - mn * k)) * (v - grey)) as [number, number, number];
    return cs.map((x) => Math.max(0, Math.min(1, x))) as [number, number, number];
  }
  private static SUNSET: string[][] = [
    ["#fff6d2", "#ffe09a", "#fcb868", "#f48a44"],
    ["#fcc878", "#f8a050", "#f07a34", "#d85a24"],
    ["#d8682a", "#c0501e", "#9a3a16", "#6e2610"],
  ];
  private sunsetK = 0;
  private static sunsetStops(k: number): string[] {
    const S = KageScene.SUNSET;
    const [a, c, t] = k < 0.6 ? [S[0], S[1], k / 0.6] : [S[1], S[2], (k - 0.6) / 0.4];
    return a.map((x, i) => lerpHex(x, c[i], t));
  }
  private updateSunset(dt: number) {
    const lvl = this.runOpts.level;
    if (!lvl?.silhouette) {
      this.env.skyRamp = null;
      this.env.sunDrop = 0;
      this.env.farTint = 0xffffff;
      return;
    }
    const st = this.sim.st;
    const run = lvl.runBefore ?? lvl.length ?? 500;
    // progress: the run carries the sky down towards dusk (all the way, with no duel to come); the walk ends it
    const runShare = lvl.bosses?.length ? 0.55 : 0.78;
    let u = Math.min(runShare, (this.sim.distance / run) * runShare);
    const b = st.duel?.boss;
    if (st.duel?.armed) u = Math.max(u, 0.58 + (b ? 0.17 * (1 - b.hp / b.max) : 0));
    if (st.epi) u = Math.max(u, 0.78 + 0.22 * Math.min(1, (st.player.x - st.epi.x0) / Math.max(1, st.epi.stop - st.epi.x0)));
    this.sunsetK += (u - this.sunsetK) * Math.min(1, dt * 1.2);
    const k = this.sunsetK;
    this.env.skyRamp = KageScene.sunsetStops;
    this.env.skyK = k;
    this.env.sunDrop = 0.04 + k * 0.3;
    this.env.sunTint = lerpColor(0xffffff, 0xff8a4a, Math.min(1, k * 1.2));
    // the far ranges dim from glowing orange to dark red with the light
    this.env.farTint = lerpColor(0xffffff, 0xb06a48, Math.max(0, (k - 0.4) / 0.6));
  }
  private updateEnvironment(dt: number) {
    const st = this.sim.st;
    this.updateSunset(dt);
    const lvl = this.runOpts.level;
    if (lvl?.wind) {
      const m = this.mountain.update(this.paused ? 0 : dt, this.sim, this.scale.width, this.scale.height, this.t, this.feetFrac * this.scale.height, this.dpr);
      this.env.windDrift = m.windDrift;
      this.env.still = m.still;
      this.env.veil = m.veil;
      audio.setValley(this.mountain.valleyK);
    } else if (this.env.windDrift || this.env.still || this.env.veil !== 1) {
      this.env.windDrift = 0;
      this.env.still = 0;
      this.env.veil = 1;
      audio.setValley(0);
    }
    // a level's journey painting (the Spirit Realm, the Burning Village's night to dawn) is crossed once: from
    // the start to the finish (Level 7: to where he stops at the sanctuary)
    this.env.panoJourney = !!this.runOpts.level;
    if (this.runOpts.level) {
      const lv = this.runOpts.level;
      // (by the level's own length: the finish line is only laid when the course gets near it, and switching to it
      // then changed the pace mid-level, so the painting jumped back and re-fetched a picture — Level 1, ~560 m.
      // Level 7 keeps its laid finish: its painting must arrive with the sanctuary.)
      const fin = this.sim.course.floats.length ? this.sim.course.finishX ?? this.sim.st.startX + lv.length * UNITS_PER_METRE : this.sim.st.startX + lv.length * UNITS_PER_METRE;
      const end = fin + (this.sim.course.floats.length ? 82 * (lv.outro?.walkSec ?? 0) : 0);
      // (never backwards: the camera eases back a little on landings and after a sprint, and a painting crossed
      // once must not slide back with it — at a join that would pull the last picture back on screen after it
      // had been let go, and it blinked in as it was fetched again. A respawn further back sets it back for real.)
      const pr = (this.camX - this.sim.st.startX) / Math.max(1, end - this.sim.st.startX);
      this.env.panoProgress = pr < this.env.panoProgress - 0.02 ? pr : Math.max(this.env.panoProgress, pr);
    }
    // the Spirit Realm's own sound: on while he is crossing it
    audio.setRealm(this.sim.course.floats.length > 0 && this.running && !this.paused && !this.sim.st.complete);
    this.env.update(dt, {
      W: this.scale.width,
      H: this.scale.height,
      zoom: this.zoom,
      z: this.bgScale,
      ground: this.feetFrac * this.scale.height,
      camX: this.camX,
      camY: this.camY,
      t: this.t,
      speed: this.running && !st.over && !this.paused ? st.speed : 12,
    });
    this.nightmareInk();
  }
  /**
   * 18% larger about its feet (every figure's origin is at its feet). A drawing that sets its own scale each frame
   * is grown from that; one that set it once is grown once (its own scale is remembered).
   */
  private nmGrow(img: Phaser.GameObjects.Sprite, by = 1.18) {
    const d = img as unknown as { nmSet?: number; nmBase?: [number, number] };
    if (d.nmSet === undefined || Math.abs(img.scaleX - d.nmSet) > 1e-9 || !d.nmBase) d.nmBase = [img.scaleX, img.scaleY];
    img.setScale(d.nmBase[0] * by, d.nmBase[1] * by);
    d.nmSet = img.scaleX;
  }

  /**
   * Level 1's night mist: soft blue-grey mist rising from the ground, thick at the ground and thinning upward,
   * two layers drifting at different speeds (in the world, behind the figures, over the ground's top).
   */
  private mist: Phaser.GameObjects.TileSprite[] = [];
  private layoutMist() {
    const on = this.runOpts.level?.n === 1 && !!this.sim;
    if (!on) {
      for (const m of this.mist) m.setVisible(false);
      return;
    }
    if (!this.mist.length) {
      if (!this.textures.exists("ground-mist2")) {
        const W = 512, H = 160;
        const t = this.textures.createCanvas("ground-mist2", W, H)!;
        const g = t.getContext();
        const rnd = (a: number) => {
          const x = Math.sin(a * 127.1) * 43758.5453;
          return x - Math.floor(x);
        };
        for (let i = 0; i < 46; i++) {
          const y = H * (0.35 + rnd(i + 3.1) * 0.65), r = 24 + rnd(i + 7.7) * 60;
          for (const dx of [-W, 0, W]) {
            const x = rnd(i + 1.3) * W + dx;
            const gr = g.createRadialGradient(x, y, 0, x, y, r);
            gr.addColorStop(0, "rgba(176,196,230,0.18)");
            gr.addColorStop(1, "rgba(176,196,230,0)");
            g.fillStyle = gr;
            g.beginPath();
            g.ellipse(x, y, r * 1.8, r, 0, 0, Math.PI * 2);
            g.fill();
          }
        }
        // thinning upward
        g.globalCompositeOperation = "destination-in";
        const v = g.createLinearGradient(0, 0, 0, H);
        // (thin at the top, thickest just above the ground, fading into the ground at the foot: no edge)
        v.addColorStop(0, "rgba(0,0,0,0)");
        v.addColorStop(0.45, "rgba(0,0,0,0.6)");
        v.addColorStop(1, "rgba(0,0,0,1)");
        g.fillStyle = v;
        g.fillRect(0, 0, W, H);
        t.refresh();
      }
      for (let i = 0; i < 2; i++) {
        const m = this.add.tileSprite(0, 0, 512, 160, "ground-mist2").setOrigin(0, 1).setAlpha(i ? 0.55 : 0.8);
        this.backLayer.add(m);
        this.mist.push(m);
      }
    }
    // (on the painting, in screen space: from the bottom of the screen up past the ground line, behind the ground
    // and the figures, which are drawn over it)
    const W = this.scale.width, H = this.scale.height, top = this.feetFrac * H - H * 0.16;
    const left = this.camX * this.zoom;
    this.mist.forEach((m, i) => {
      const h = (H - top) * (i ? 1.15 : 1);
      m.setVisible(true).setSize(W / (i ? 1.3 : 1) + 4, 160).setScale(i ? 1.3 : 1, h / 160).setPosition(0, H);
      m.tilePositionX = left * (i ? 0.4 : 0.3) + this.t * (i ? 10 : 18);
      this.backLayer.bringToTop(m);
    });
    // (behind the figures: they are drawn above the world layer's ground; keep the mist under the hero layer)
  }

  /**
   * Temple Road: the painting's own ground (its road under him) darkens little by little towards the sensei, to the
   * dark of his rock: a wash over the ground below the path, darker to the right as the end comes near.
   */
  private templeDark: Phaser.GameObjects.Graphics | null = null;
  private layoutTempleDark() {
    const lv = this.runOpts.level;
    if (!lv || lv.n !== 4 || !this.sim) {
      this.templeDark?.setVisible(false);
      return;
    }
    if (!this.templeDark) {
      this.templeDark = this.add.graphics().setDepth(1e5);
      this.backLayer.add(this.templeDark);
    }
    const W = this.scale.width, H = this.scale.height;
    const left = this.camX - this.viewW * this.playerFrac, right = left + this.viewW;
    const a0 = this.senseiDark(left) * 0.9, a1 = this.senseiDark(right) * 0.9;
    const g = this.templeDark;
    g.clear();
    if (a0 <= 0 && a1 <= 0) return;
    const top = this.feetFrac * H - 2;
    const c = SENSEI_DARK;
    g.fillGradientStyle(c, c, c, c, a0, a1, a0, a1);
    g.fillRect(0, top, W, H - top);
    g.setVisible(true);
    this.backLayer.bringToTop(g);
  }

  /** The Nightmare: a white wash over the painting, 50% at the bottom of the screen fading to nothing at the top */
  private veil: Phaser.GameObjects.Image | null = null;
  private layoutVeil() {
    if (!this.nightmare) {
      this.veil?.setVisible(false);
      return;
    }
    if (!this.veil) {
      if (!this.textures.exists("nm-veil")) {
        const t = this.textures.createCanvas("nm-veil", 4, 256)!;
        const g = t.getContext();
        const gr = g.createLinearGradient(0, 0, 0, 256);
        gr.addColorStop(0, "rgba(255,255,255,0)");
        gr.addColorStop(1, "rgba(255,255,255,0.5)");
        g.fillStyle = gr;
        g.fillRect(0, 0, 4, 256);
        t.refresh();
      }
      this.veil = this.add.image(0, 0, "nm-veil").setOrigin(0, 0).setDepth(1e6);
      this.backLayer.add(this.veil);
    }
    this.backLayer.bringToTop(this.veil);
    this.veil.setVisible(true).setPosition(0, 0).setDisplaySize(this.scale.width, this.scale.height);
  }

  /** The Nightmare: everyone (Kage and every opponent) is a flat black figure against the painting. */
  private inkSil = false;
  private nightmareInk() {
    const on = this.nightmare && !!this.env.pano;
    // (every frame: a new run resets the silhouette switch)
    if (!on && !this.inkSil) return;
    this.inkSil = on;
    SIL.c = 0x050304;
    CharacterView.silhouette = on || !!this.runOpts.level?.silhouette;
  }

  // ───────────────────────────── loop
  /** ?rig=1 debug sheet: poses drawn large for art review */
  private rigSheet() {
    const g = this.actors;
    g.clear();
    this.fx.clear();
    const z = this.zoom;
    const W = this.scale.width / z;
    const p = this.sim.st.player;
    const baseX = this.camX - this.viewW * this.playerFrac;
    const top = this.camY - (this.feetFrac) * (this.scale.height / z);
    const items: { pose: ReturnType<typeof heroPose>; style: RigStyle; flip?: boolean }[] = [];
    const t = this.t;
    const fakeP = { ...p, alive: true, grounded: true, slashT: -1, groundT: 1 };
    for (let i = 0; i < 4; i++) items.push({ pose: heroPose(fakeP, { phase: i / 4 + (t % 1) * 0, swordOut: 0 }, t, true), style: HERO_STYLE });
    items.push({ pose: heroPose({ ...fakeP, grounded: false, airT: 0.2, vy: -400 }, this.anim, t, true), style: HERO_STYLE });
    items.push({ pose: heroPose({ ...fakeP, grounded: false, airT: 0.5, vy: 500 }, this.anim, t, true), style: HERO_STYLE });
    items.push({ pose: heroPose({ ...fakeP, slashT: 0.04, slashN: 1 }, this.anim, t, true), style: HERO_STYLE });
    items.push({ pose: heroPose({ ...fakeP, slashT: 0.12, slashN: 1 }, this.anim, t, true), style: HERO_STYLE });
    items.push({ pose: heroPose(fakeP, this.anim, t, false), style: HERO_STYLE });
    const pal = paletteFor(0);
    const es = (kind: "sword" | "knife" | "star", phase: "idle" | "windup", tt: number) =>
      enemyPose({ id: 1, kind, x: 0, y: 0, minX: 0, phase, t: tt, thrown: 0, aggression: 1, deadT: 0, aim: null }, t);
    const st = (c: "bandit" | "shinobi" | "cloak"): RigStyle => ({ costume: c, ink: ENEMY_INK, far: ENEMY_FAR, accent: pal.enemyAccent, steel: 0x40434d, edge: 0xdfe5ee, eye: 0xff3b3b });
    items.push({ pose: es("sword", "idle", 0), style: st("bandit"), flip: true });
    items.push({ pose: es("sword", "windup", 0.3), style: st("bandit"), flip: true });
    items.push({ pose: es("knife", "idle", 0), style: st("shinobi"), flip: true });
    items.push({ pose: es("knife", "windup", 0.3), style: st("shinobi"), flip: true });
    items.push({ pose: es("star", "idle", 0), style: st("cloak"), flip: true });
    items.push({ pose: es("star", "windup", 0.3), style: st("cloak"), flip: true });
    const cols = 5, sc = 1.6;
    items.forEach((it, i) => {
      const cx = baseX + (W / cols) * (i % cols) + W / cols / 2;
      const cy = top + 150 + Math.floor(i / cols) * 160;
      g.fillStyle(0xffffff, 0.5).fillRect(cx - W / cols / 2 + 4, cy - 140, W / cols - 8, 150);
      drawRig(g, it.pose, cx, cy, it.style, { t, scale: sc, flip: it.flip });
    });
  }

  /** ?bossart=<id> quality gate: the boss in every animation state, at gameplay scale beside the samurai, and close up */
  private gallery: { view: BossView; b: BossState; x: number; y: number; scale: number; label: Phaser.GameObjects.Text }[] = [];
  private galleryId = (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("bossart")) || "";
  private bossGallery(dt: number) {
    const id = (this.galleryId === "1" ? "crimson-ronin" : this.galleryId) as BossId;
    const z = this.zoom;
    const W = this.scale.width / z;
    const baseX = this.camX - this.viewW * this.playerFrac;
    const top = this.camY - this.feetFrac * (this.scale.height / z);
    if (!this.gallery.length) {
      const states: [string, (b: BossState) => void][] = [
        ["run", (b) => { b.mode = "chase"; b.facing = 1; }],
        ["guard", (b) => { b.mode = "chase"; b.facing = -1; }],
        ["prep", (b) => { b.mode = "attack"; b.attack = id === "crimson-ronin" ? "charge" : "slide"; b.t = 0.5; b.scale = 1; }],
        ["strike", (b) => { b.mode = "attack"; b.attack = id === "crimson-ronin" ? "charge" : "slide"; b.t = 1.05; b.scale = 1; }],
        ["raise", (b) => { b.mode = "attack"; b.attack = id === "crimson-ronin" ? "double" : "volley"; b.t = 0.5; b.scale = 1; b.air = 0; }],
        ["open", (b) => { b.mode = "open"; b.t = 0.5; }],
        ["hurt", (b) => { b.mode = "hurt"; b.t = 0.2; }],
        ["defeat", (b) => { b.mode = "defeat"; b.t = 1.0; }],
      ];
      states.forEach(([name, f], i) => {
        const b = newBoss(id, 0);
        f(b);
        const view = new BossView(this, this.worldLayer, id);
        const label = this.add.text(0, 0, name, { fontFamily: "sans-serif", fontSize: "11px", color: "#ffffff", stroke: "#000", strokeThickness: 3 }).setOrigin(0.5, 0);
        this.worldLayer.add(label);
        this.gallery.push({ view, b, x: 0, y: 0, scale: 1, label });
      });
      // a close-up (3x) of the guard pose
      const b = newBoss(id, 0);
      b.mode = "chase";
      b.facing = -1;
      const view = new BossView(this, this.worldLayer, id);
      const label = this.add.text(0, 0, "close-up", { fontFamily: "sans-serif", fontSize: "11px", color: "#ffffff", stroke: "#000", strokeThickness: 3 }).setOrigin(0.5, 0);
      this.worldLayer.add(label);
      this.gallery.push({ view, b, x: 0, y: 0, scale: 3.2, label });
    }
    const cols = 5;
    const g = this.actors;
    g.clear();
    this.fx.clear();
    // the gallery runs with the world so cloth trails as it would in a duel
    this.camX += dt * 320;
    this.gallery.forEach((it, i) => {
      const big = it.scale > 1;
      const cx = big ? baseX + W * 0.83 : baseX + 60 + (W * 0.62 / cols) * (i % cols) + 30;
      const cy = big ? top + 470 : top + 200 + Math.floor(i / cols) * 200;
      it.view.scale = it.scale;
      it.view.update2(it.b, cx, cy, this.t, dt, 0xffffff, 0);
      it.label.setPosition(cx, cy + 6).setScale(1 / Math.max(0.6, this.zoom / this.dpr));
      if (!big && i === 0) {
        // the samurai at the same scale, for reference
        const hp = heroPose({ ...this.sim.st.player, alive: true, grounded: true, slashT: -1, groundT: 1 }, { phase: (this.t * 1.5) % 1, swordOut: 0 }, this.t, true);
        drawRig(g, hp, cx - 46, cy, HERO_STYLE, { t: this.t });
      }
    });
  }

  /** ?cast=1: every character at gameplay scale and 3× (running), plus a Ronin and a Kunoichi running both ways and turning */
  private castViews: { v: CharacterView; kind: string; big: boolean; i: number }[] = [];
  private castMode = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("cast") === "1";
  private castTime = 0;
  private castSheet(dt: number) {
    const z = this.zoom;
    const W = this.scale.width / z;
    this.camX += dt * 300;
    const baseX = this.camX - this.viewW * this.playerFrac;
    const top = this.camY - this.feetFrac * (this.scale.height / z);
    this.castTime += dt;
    const kinds: CastId[] = ["hero", "bandit", "shinobi", "monk"];
    if (!this.castViews.length) {
      kinds.forEach((k, i) => this.castViews.push({ v: new CharacterView(this, this.worldLayer, k), kind: k, big: false, i }));
      kinds.forEach((k, i) => this.castViews.push({ v: new CharacterView(this, this.worldLayer, k), kind: k, big: true, i }));
      this.castViews.push({ v: new CharacterView(this, this.worldLayer, "crimson-ronin"), kind: "ronin-turns", big: false, i: 0 });
      this.castViews.push({ v: new CharacterView(this, this.worldLayer, "silent-kunoichi"), kind: "kunoichi-turns", big: false, i: 1 });
      for (const c of this.castViews) if (c.big) c.v.zoom = 2.6;
    }
    this.actors.clear();
    this.fx.clear();
    const T = this.castTime;
    for (const c of this.castViews) {
      const light = 0xffffff;
      if (c.kind.endsWith("turns")) {
        // run right ahead, brake, turn, charge left (toward the camera's left), turn back: velocity-true
        const cyc = T % 4;
        const rel = cyc < 1.6 ? -200 + cyc * 250 : cyc < 2.0 ? 200 - (cyc - 1.6) * 300 : cyc < 3.2 ? 80 - (cyc - 2) * 520 : -544 + (cyc - 3.2) * 430;
        const facing: -1 | 1 = cyc < 1.75 || cyc >= 3.25 ? 1 : -1;
        const x = baseX + W * 0.55 + rel - 120 + c.i * 40, y = top + 250 + c.i * 130;
        const pose = c.kind.startsWith("ronin") ? { ...BASE_POSE, lean: 0.3, armSwing: 26, upperF: 0, foreF: 60, weapon: Math.PI - 0.5, twoHand: 0 } : { ...BASE_POSE, lean: 0.55, upperF: -55, foreF: -70, upperB: -60, foreB: -75, weapon: Math.PI - 0.25, weaponB: Math.PI - 0.15, twoHand: 0, armSwing: 8 };
        c.v.update({ x, y, facing, pose, legs: "gait", grounded: true, dt, t: this.t, light, groundAt: () => y });
        continue;
      }
      const x = c.big ? baseX + 120 + c.i * 230 : baseX + 70 + c.i * 70;
      const y = c.big ? top + 380 : top + 150;
      const fake = { ...this.sim.st.player, x, y, alive: true, grounded: true, slashT: -1, throwT: -1, act: null, groundT: 1, landImpact: 0 };
      const o = c.kind === "hero" ? heroFrame(fake, { guard: 0 }, this.t, true) : enemyFrame({ id: c.i, kind: c.kind === "bandit" ? "sword" : c.kind === "shinobi" ? "knife" : "star", x, y, minX: 0, phase: "advance", t: 0.2, thrown: 0, aggression: 1, deadT: 0, aim: null }, this.t);
      if (c.kind !== "hero") o.pose.armSwing = 24;
      c.v.update({ x, y, facing: 1, pose: o.pose, legs: "gait", grounded: true, dt, t: this.t, light, groundAt: () => y });
    }
  }

  update(_time: number, deltaMs: number) {
    if (this.castMode) {
      const d = Math.min(0.05, deltaMs / 1000);
      this.t += d;
      this.updateCamera(0);
      this.updateEnvironment(0);
      this.castSheet(d);
      return;
    }
    if (this.galleryId) {
      this.t += deltaMs / 1000;
      this.updateCamera(0);
      this.updateEnvironment(0);
      this.syncTerrain();
      this.bossGallery(Math.min(0.05, deltaMs / 1000));
      return;
    }
    if (this.debugRig) {
      this.t += deltaMs / 1000;
      this.updateCamera(0);
      this.updateEnvironment(0);
      this.rigSheet();
      return;
    }
    const dt = Math.min(this.fastTest ? 0.25 : 0.05, deltaMs / 1000);
    this.t += dt;
    const sim = this.sim;
    const p = sim.st.player;

    // Level 7: nothing moves until every rock is loaded (no running onto rocks that are not drawn yet)
    // (a rock that never arrives, after 25 s: go on rather than hang)
    // and no level sets off before the characters' drawings are here (on a slow connection he would run as the
    // stand-in figure and then switch to his drawings mid-run: a flicker), nor before its painting is on screen
    const artMissing = this.artMissing() || (this.sim.st.t < 0.05 && !(this.env?.sceneryReady() ?? true));
    const lvo = this.runOpts.level;
    const wantPano = lvo ? panoFor(lvo.prologue ?? levelPalette(lvo)) : null;
    // (the endless run: the Nightmare's painting and its grounds)
    const sceneUp = !!this.env && ((!wantPano && !this.nightmare) || !!this.env.pano) && this.env.sceneryReady() && !this.artMissing() && !!this.heroSprite && (!this.nightmare || nightmareGroundReady(this));
    this.readyFrames = sceneUp ? this.readyFrames + 1 : 0;
    const rocksWait = artMissing && !(this.rocksMissingSince && performance.now() - this.rocksMissingSince > 25000);
    if (rocksWait) {
      this.rocksMissingSince ||= performance.now();
      this.acc = 0;
    } else this.rocksMissingSince = 0;
    if (this.loaderHold) this.acc = 0;
    if (this.running && !this.paused && !rocksWait && !this.loaderHold) {
      this.gen.pump(sim.course, p.x + 4200, 3);
      const scale = this.freeze > 0 ? 0 : this.slowmo > 0 ? 0.35 : 1;
      this.freeze = Math.max(0, this.freeze - dt);
      this.slowmo = Math.max(0, this.slowmo - dt);
      this.acc += dt * scale;
      sim.calm = this.calm;
      let n = 0;
      while (this.acc >= STEP && n++ < (this.fastTest ? 40 : 14)) {
        // the first run: at the first jump and the first foe the world holds, and waits for the right tap
        if (this.teachHold) {
          const ok = this.teachHold === "jump" ? this.input0.jump : this.input0.slash;
          if (!ok) {
            this.input0 = { jump: false, slash: false, throw: false };
            this.acc = 0;
            break;
          }
          this.teach?.delete(this.teachHold);
          this.teachHold = null;
          this.hooks.onEvent({ type: "teach", what: null, left: this.teach?.size ?? 0 } as unknown as SimEvent, sim);
          if (this.teach && this.teach.size === 0) this.teach = null;
        } else if (this.teach && this.coach && !sim.st.fight && !sim.st.over && sim.st.speed > 0) {
          const c = this.coach.input(sim);
          const want = c.jump && this.teach.has("jump") ? "jump" : c.slash && this.teach.has("slash") ? "slash" : null;
          if (want) {
            this.teachHold = want;
            this.input0 = { jump: false, slash: false, throw: false };
            this.hooks.onEvent({ type: "teach", what: want, left: this.teach.size } as unknown as SimEvent, sim);
            this.acc = 0;
            break;
          }
        }
        const fi = sim.st.fight;
        const inp = fi
          ? this.pilot ? { jump: false, slash: false, ...this.fightPilot.input(fi, 7) } : { ...this.input0, sprint: this.sprintHeld }
          : this.duelPilot && sim.st.duel?.boss ? this.duelPilot.input(sim) : this.pilot ? (sim.st.horde ? this.hordePilot(sim) : this.pilot.input(sim)) : { ...this.input0, sprint: this.sprintHeld };
        this.capturePrev(sim);
        // the ghost army enters just beyond the right edge of this screen
        if (sim.st.horde) sim.st.horde.edge = sim.st.player.x + this.viewW * (1 - this.playerFrac) + 20;
        sim.step(inp);
        this.input0 = { jump: false, slash: false, throw: false };
        this.acc -= STEP;
        for (const e of sim.events) this.onSimEvent(e);
        sim.events.length = 0;
      }
      if (sim.st.over && !this.overSent && p.deadT > 1.0) {
        // in the running he gets back up a little way back; in a duel or a fight the run ends as before
        const free = this.reviving;
        this.reviving = false;
        if (!(sim.canRespawn && (free || this.hooks.spendLife(sim)) && this.respawn())) {
          this.overSent = true;
          this.hooks.onOver(sim);
        }
      }
      if (sim.st.complete && !this.completeSent) {
        this.completeT += dt;
        if (this.completeT > (sim.st.duel ? 0.3 : 1.7)) {
          this.completeSent = true;
          this.hooks.onComplete(sim);
        }
      }
      this.hooks.onFrame(sim);
      this.applyLerp(Math.min(1, this.acc / STEP));
    } else if (!this.running) {
      // home screen: let the world breathe
      this.camX += dt * 14;
    }

    // duels draw the camera in a little, so the boss reads larger
    const wantDuel = sim.st.duel && sim.st.duel.boss && sim.st.duel.boss.mode !== "gone" ? 1 : 0;
    const dk = this.duelK + (wantDuel - this.duelK) * Math.min(1, dt * 1.5);
    const fi = sim.st.fight;
    const fk = this.fightK + ((fi || (this.runOpts.sim.standStart && sim.st.t < 1) ? 1 : 0) - this.fightK) * Math.min(1, dt * 1.4);
    // the fight: the whole arena in frame, held still (a fixed stage, not a chase)
    const fw = fi ? fi.half * 2 + 110 : this.fightW;
    const fwNow = this.fightW <= 0 ? fw : this.fightW + (fw - this.fightW) * Math.min(1, dt * 2);
    if (Math.abs(dk - this.duelK) > 0.0005 || Math.abs(fk - this.fightK) > 0.0005 || Math.abs(fwNow - this.fightW) > 0.5) {
      this.duelK = dk;
      this.fightK = fk;
      this.fightW = fwNow;
      this.layout();
    }
    this.updateCamera(dt);
    this.updateEnvironment(this.paused ? 0 : dt);
    this.layoutVeil();
    this.layoutTempleDark();
    this.layoutMist();
    this.syncTerrain();
    this.layoutGraveGround();
    if (!this.graveGround) this.drawSkyGlow();
    else this.skyGlow?.clear();
    this.syncObstacles();
    if (this.senseiView) {
      const W = this.scale.width, H = this.scale.height, viewH = H / this.zoom;
      this.senseiView.layout({ W, H, camX: this.camX + this.viewW * (0.5 - this.playerFrac), camY: this.groundY(this.sim.st.player.x), viewW: this.viewW, viewH, feetY: this.feetFrac * H });
    }
    if (this.hordeView) {
      const W = this.scale.width, H = this.scale.height, viewH = H / this.zoom;
      this.hordeView.layout({ W, H, camX: this.camX + this.viewW * (0.5 - this.playerFrac), camY: this.sim.st.player.y, viewW: this.viewW, viewH, feetY: this.feetFrac * H });
    }
    if (this.floatsView) {
      const left = this.camX - this.viewW * this.playerFrac - 300;
      // (their 10% wash of the painting's colour comes with everyone else's, from the action plate's print pass)
      const pano = this.env.pano;
      this.floatsView.update(this.sim, { x0: left, x1: left + this.viewW + 700, camX: this.camX, camY: this.camY, startX: this.sim.st.startX }, this.t);
      this.spiritMist?.update({ W: this.scale.width, H: this.scale.height, ground: this.feetFrac * this.scale.height, camX: this.camX, t: this.t, dt, stripX: pano ? pano.stripX(this.scale.width / 2) : null });
    }
    this.drawActors(this.paused ? 0 : dt);
    this.drawLetterbox(dt);
    this.drawReveal(dt);
    if (this.flood) this.flood.t += dt;
    this.updateMemory(this.paused ? 0 : dt);
    this.updateComic(dt);
    this.terrainRush = Math.max(0, this.terrainRush - dt);
    let fa = Math.max(0, this.flash.alpha - dt * 3);
    // a calmer screen: no flash brighter than a hint (the black of a fade is not a flash, and stays)
    if (prefs.calm && this.flash.fillColor !== 0x000000) fa = Math.min(fa, 0.08);
    this.flash.setAlpha(fa).setVisible(fa > 0.001);
    // put the sim back exactly as it stepped
    for (const l of this.lerped) { l.o.x = l.x; l.o.y = l.y; }
    this.lerped.length = 0;
    if (this.bossLerped && this.bossPrev) {
      this.bossPrev.o.rel = this.bossLerped.rel;
      this.bossPrev.o.air = this.bossLerped.air;
    }
    this.bossLerped = null;
  }

  private capturePrev(sim: Sim) {
    const out = this.prevPos;
    out.length = 0;
    const st = sim.st;
    out.push({ o: st.player, x: st.player.x, y: st.player.y });
    for (const e of st.enemies) out.push({ o: e, x: e.x, y: e.y });
    for (const q of st.projs) out.push({ o: q, x: q.x, y: q.y });
    const b = st.duel?.boss as unknown as { x: number; y: number } | null | undefined;
    if (b && typeof b.x === "number") out.push({ o: b, x: b.x, y: b.y });
    const bs = st.duel?.boss;
    this.bossPrev = bs ? { o: bs, rel: bs.rel, air: bs.air } : null;
  }

  /** Draw this frame at the in-between point of the last sim step. Restored at the end of update(). */
  private applyLerp(a: number) {
    this.lerped.length = 0;
    if (a >= 0.999) return;
    for (const pv of this.prevPos) {
      const o = pv.o, cx = o.x, cy = o.y;
      const dx = cx - pv.x, dy = cy - pv.y;
      if (Math.abs(dx) > 80 || Math.abs(dy) > 80) continue; // teleport or respawn: don't smear
      this.lerped.push({ o, x: cx, y: cy });
      o.x = pv.x + dx * a;
      o.y = pv.y + dy * a;
    }
    const bp = this.bossPrev;
    if (bp && bp.o === this.sim.st.duel?.boss) {
      const o = bp.o, dr = o.rel - bp.rel, da = o.air - bp.air;
      if (Math.abs(dr) < 80 && Math.abs(da) < 80) {
        this.bossLerped = { rel: o.rel, air: o.air };
        o.rel = bp.rel + dr * a;
        o.air = bp.air + da * a;
      }
    }
  }

  private updateCamera(dt: number) {
    const p = this.sim.st.player;
    const H = this.scale.height;
    if (this.running) this.camX = p.x;
    let ty = this.camY;
    // (the sensei's field: the camera stays on the ground, so a jump is seen as a jump)
    if (this.senseiView && this.sim.st.fight) ty = this.groundY(this.sim.st.fight.k.x);
    else if (p.alive) {
      if (p.grounded) ty = p.y;
      else if (p.y < this.camY - 120) ty = p.y + 120;
      else if (p.y > this.camY + 60) ty = Math.min(p.y - 60, this.camY + 600);
    }
    // (a long fall: the camera goes down with him, quickly, so what is below comes into view in time)
    this.camY += (ty - this.camY) * Math.min(1, dt * (p.grounded ? 5 : p.vy > 500 ? 11 : 2.5));
    const viewH = H / this.zoom;
    this.lead += ((this.sim.st.boost || 0) - this.lead) * Math.min(1, dt * 3);
    // a standing duel: the camera settles on the fight, both of them in frame whichever side she is on
    const sb = this.sim.standing ? this.sim.st.duel?.boss : null;
    const standTo = sb && sb.mode !== "gone" ? 1 : 0;
    this.standK += (standTo - this.standK) * Math.min(1, dt * 1.2);
    if (sb) this.standOff += (Math.max(-160, Math.min(160, sb.rel * 0.5)) - this.standOff) * Math.min(1, dt * 1.6);
    let cx = this.camX + this.viewW * (0.5 - this.playerFrac + 0.05 * this.lead) * (1 - this.standK) + this.standOff * this.standK;
    // the walk into the cave: the camera comes to rest before he does, so he walks on into the mouth and
    // stops a little left of the screen's centre (a soft limit, no jolt)
    const epi = this.sim.st.epi;
    if (epi && this.runOpts.level?.outro?.stopHold !== undefined) {
      const lim = epi.stop + this.viewW * 0.08, soft = this.viewW * 0.18;
      if (cx > lim - soft) cx = lim - soft * Math.exp(-(cx - (lim - soft)) / soft);
    }
    // the fight: locked on the arena's centre
    const fa = this.sim.st.fight;
    if (fa) cx += (fa.cx - cx) * this.fightK;
    let cy = this.camY - (this.feetFrac - 0.5) * viewH;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const amp = prefs.calm ? 0.2 : 1;
      cx += (Math.random() - 0.5) * 8 * this.shake * 10 * amp;
      cy += (Math.random() - 0.5) * 8 * this.shake * 10 * amp;
    }
    // punch-in: a quick push towards the samurai on a hit, released in steps
    this.punch = Math.max(0, this.punch - dt * 2.6);
    // (big hits release in steps, a comic beat; the small punch of every kill eases out, or at speed, with kills
    // coming fast, the stepping makes the whole picture judder)
    const pk = this.punch > 0.3 ? Math.ceil(this.punch * 6) / 6 : this.punch;
    cx += (p.x - cx) * 0.22 * pk;
    cy += (p.y - 40 - cy) * 0.22 * pk;
    // a slight Dutch tilt while a boss is attacking
    const b = this.sim.st.duel?.boss;
    const tiltTo = b && (b.mode === "attack" || b.mode === "open") ? (b.order % 2 ? -0.035 : 0.035) : 0;
    this.tilt += (tiltTo - this.tilt) * Math.min(1, dt * 3);
    // dramatic beats: the camera moves on twos too
    const stepped = this.slowmo > 0 || !!this.flood;
    this.camClock += dt;
    if (!stepped || this.camClock >= 1 / 12 || !this.camHeld) {
      this.camClock = 0;
      this.camHeld = { x: cx, y: cy, z: this.zoom * (1 + 0.08 * pk), r: this.tilt };
    }
    const ch = this.camHeld;
    this.worldCam.setZoom(ch.z).setRotation(ch.r);
    this.cameras.main.setRotation(ch.r * 0.6).setZoom(1 + Math.abs(ch.r) * 1.6);
    this.nearCam.setRotation(ch.r * 0.8).setZoom(1 + Math.abs(ch.r) * 1.6);
    this.worldCam.centerOn(ch.x, ch.y);
    this.heroCam.setZoom(ch.z).setRotation(ch.r).centerOn(ch.x, ch.y);
  }

  /** ground pieces may be built several per frame for a moment (after a respawn jumps the camera back) */
  private terrainRush = 0;

  /** Get him back on his feet about 20 m back (see Sim.respawn): the camera cuts there under a dip to black. */
  private respawn() {
    const sim = this.sim;
    if (!sim.respawn()) return false;
    const p = sim.st.player;
    this.heroView?.teleport(p.x);
    this.heroSprite?.teleport(p.x);
    this.camX = p.x;
    this.camY = p.y;
    this.prevPos = [];
    this.trail = [];
    this.slowmo = 0;
    this.freeze = 0;
    this.acc = 0;
    this.terrainRush = 0.6;
    this.flash.setFillStyle(0x000000).setAlpha(1).setVisible(true);
    return true;
  }

  /** the Gravekeeper's arena: its painted ground (fog bank, stone plateau, pool) in place of the coded ground */
  private graveGround: Phaser.GameObjects.Image | null = null;
  private graveUnder: Phaser.GameObjects.Rectangle | null = null;
  private get graveArena() {
    return !!this.runOpts.level?.bosses?.includes("gravekeeper");
  }
  private layoutGraveGround() {
    if (!this.graveArena) return;
    const A = GRAVE_GROUND;
    if (!this.graveGround && this.textures.exists(A.key)) {
      this.graveUnder = this.add.rectangle(0, 0, 4, 4, A.under).setOrigin(0.5, 0);
      this.graveGround = this.add.image(0, 0, A.key).setOrigin(0.5, A.top / A.h);
      this.worldLayer.addAt(this.graveUnder, 0);
      this.worldLayer.addAt(this.graveGround, 1);
    }
    if (!this.graveGround || !this.graveUnder) return;
    // wide enough for the whole view, centred on it; its stone floor on the line they stand on
    const H = this.scale.height, viewH = H / this.zoom;
    // (centred on what the camera actually shows, which in the fight is the arena, not the runner's framing: the
    // painting must never end inside the screen)
    const wv = this.worldCam.worldView, vw = wv.width > 10 ? wv.width : this.viewW;
    const cx = wv.width > 10 ? wv.centerX : this.camX + this.viewW * (0.5 - this.playerFrac), gyc = this.groundY(cx);
    const s = (Math.max(vw, this.viewW) * 1.4) / A.w;
    this.graveGround.setScale(s).setPosition(cx, gyc);
    // and below the painting, its darkest stone carried on to the bottom of the screen
    const bottom = gyc + (A.h - A.top) * s - 2;
    this.graveUnder.setPosition(cx, bottom).setSize(Math.max(vw, this.viewW) * 1.5, viewH + 200);
  }

  /**
   * Temple Road (Level 4): how dark the ground is at world x, 0 → 1 over the last stretch of the road, as the old
   * sensei on his dark rock comes into the painting at its end.
   */
  private senseiDark(x: number) {
    const lv = this.runOpts.level;
    if (!lv || lv.n !== 4 || !this.sim) return 0;
    const len = lv.length * UNITS_PER_METRE;
    const fin = this.sim.course.finishX ?? this.sim.st.startX + len;
    const k = Phaser.Math.Clamp((x - (fin - len * 0.3)) / (len * 0.3), 0, 1);
    return Math.sin((k * Math.PI) / 2);
  }

  /** the Nightmare's chunk (painting position) behind world x when Kage stands there */
  private nmChunkOf(x: number) {
    const pano = this.env.pano!;
    return (pano.stripX(this.scale.width * this.playerFrac) + ((x - this.camX) * 0.55 * this.zoom) / pano.view.scale) / NIGHTMARE.w;
  }

  private syncTerrain() {
    // (the ghost army's field is its own painted ground; so is the Gravekeeper's arena, and the sensei's)
    if (this.painted) {
      if (this.senseiView) for (const id of [...this.terrain.keys()]) this.dropTerrain(id);
      return;
    }
    if (this.graveArena && this.graveGround) {
      for (const id of [...this.terrain.keys()]) this.dropTerrain(id);
      return;
    }
    const course = this.sim.course;
    const left = this.camX - this.viewW * this.playerFrac - 300;
    const right = left + this.viewW + 700;
    const ps = course.platforms;
    let made = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (p.x1 < left || p.x0 > right) continue;
      if (this.terrain.has(p.id)) continue;
      if (made++ > (this.terrainRush > 0 ? 12 : 0)) break; // one ground piece per frame: no stacked spikes of canvas work
      crumb(`ground ${p.id} (${this.terrain.size} alive, pool ${this.platPool.length})`);
      const b = platformBounds(p);
      const w = b.x1 - b.x0, h = b.y1 - b.y0;
      // ground is painted on a CPU canvas (willReadFrequently): iPhone Safari otherwise keeps it on the
      // GPU, and copying GPU canvases into WebGL is where iOS was killing the page mid-level
      // drawn as vector shapes (no canvas, nothing copied into WebGL): see GraphicsPen
      const k0 = this.terrainK(p, p.x0), k1 = this.terrainK(p, p.x1);
      const palAt = (k: number) => (k <= 0 || p.stage === 0 ? this.palOf(p.stage - (k <= 0 && p.stage > 0 ? 1 : 0)) : blendTerrain(this.palOf(p.stage - 1), this.palOf(p.stage), k));
      const obs = course.obstacles.filter((o) => o.x >= p.x0 && o.x < p.x1);
      // the Nightmare: its painted grounds, following the painting behind
      if (this.nightmare && p.kind !== "bridge" && this.env.pano) {
        // (wait for the painting to be placed and the grounds to arrive: the piece is laid a frame or two later)
        if (!this.env.pano.view.dh || !nightmareGroundReady(this)) continue;
        const leftOpen = !ps[i - 1] || ps[i - 1].x1 < p.x0 - 0.5, rightOpen = !ps[i + 1] || ps[i + 1].x0 > p.x1 + 0.5;
        const ropes = buildNightmareGround(this, p, (x) => this.nmChunkOf(x), NIGHTMARE.keys.length, leftOpen, rightOpen);
        if (ropes.length) {
          const top = Math.min(p.y0, p.y1) + NM_DEPTH - 6;
          const body = this.add.rectangle(p.x0, top, p.x1 - p.x0, 1600, 0x07070a).setOrigin(0);
          for (const r of ropes) this.worldLayer.addAt(r, 0);
          // the ropes in order, the first (the bottom ground) lowest
          for (let j = ropes.length - 1; j >= 0; j--) this.worldLayer.moveTo(ropes[j], 0);
          this.worldLayer.addAt(body, 0);
          const holder = this.add.graphics();
          this.worldLayer.addAt(holder, 0);
          this.terrain.set(p.id, { img: holder, body, key: "", x1: p.x1, ropes });
          continue;
        }
      }
      const img = this.add.graphics();
      drawPlatform(new GraphicsPen(img), p, ps[i - 1], ps[i + 1], palAt((k0 + k1) / 2), obs);
      // (Temple Road: towards the sensei the ground darkens, little by little, into the dark of his rock)
      const dk0 = this.senseiDark(p.x0), dk1 = this.senseiDark(p.x1);
      if (dk0 > 0 || dk1 > 0) {
        const t0 = p.y0 - 1, t1 = p.y1 - 1, bot = Math.max(p.y0, p.y1) + 600;
        const c = SENSEI_DARK, a0 = dk0 * 0.95, a1 = dk1 * 0.95;
        img.fillGradientStyle(c, c, c, c, a0, a1, a0, a1);
        img.fillTriangle(p.x0, t0, p.x1, t1, p.x1, bot);
        img.fillTriangle(p.x0, t0, p.x1, bot, p.x0, bot);
      }
      void b; void w; void h;
      const key = "";
      let body: Phaser.GameObjects.Rectangle | null = null;
      if (p.kind !== "bridge") {
        const taper = p.kind === "stone" ? 14 : p.kind === "ledge" ? 8 : 0;
        body = this.add.rectangle(p.x0 + taper * 0.5, b.y1 - 1, p.x1 - p.x0 - taper, 1600, lerpColor(lerpColor(palAt((k0 + k1) / 2).body, 0x07080c, 0.82), SENSEI_DARK, this.senseiDark((p.x0 + p.x1) / 2) * 0.95)).setOrigin(0);
        this.worldLayer.addAt(body, 0);
      }
      this.worldLayer.addAt(img, 0);
      this.terrain.set(p.id, { img, body, key, x1: p.x1 });
    }
    for (const [id, t] of this.terrain) if (t.x1 < left - 400) this.dropTerrain(id);
  }

  /**
   * The sky's light on the ground: across the top of every piece of ground on screen, the light of the sky above
   * (the painting's own colour, as lit for the hero) at 30% fading to nothing a little way down. Not on bridges
   * (planks over air) or the Spirit Realm's floating rocks.
   */
  private skyGlow: Phaser.GameObjects.Graphics | null = null;
  private drawSkyGlow() {
    if (!this.skyGlow || !this.skyGlow.scene) {
      this.skyGlow = this.add.graphics();
      this.worldLayer.add(this.skyGlow);
    }
    const g = this.skyGlow;
    g.clear();
    if (this.floatsView || !this.washCol) return;
    // just above the ground's own drawings (they sit at the bottom of the layer), below everything else there
    const L = this.worldLayer;
    let top = -1;
    for (const t of this.terrain.values()) top = Math.max(top, L.getIndex(t.img), t.body ? L.getIndex(t.body) : -1);
    const want = top + 1, at = L.getIndex(g);
    if (at !== want && at !== top) L.moveTo(g, at < want ? top : want);
    const [r, gg, b] = KageScene.lightOf(this.washCol);
    const col = (Math.round(r * 255) << 16) | (Math.round(gg * 255) << 8) | Math.round(b * 255);
    const left = this.camX - this.viewW * this.playerFrac - 80;
    const right = left + this.viewW + 160;
    const D = 170;
    for (const p of this.sim.course.platforms) {
      if (p.x1 < left || p.x0 > right || p.kind === "bridge") continue;
      const x0 = Math.max(p.x0, left), x1 = Math.min(p.x1, right);
      if (x1 <= x0) continue;
      const yAt = (x: number) => p.y0 + ((p.y1 - p.y0) * (x - p.x0)) / Math.max(1, p.x1 - p.x0);
      // flat ground in one piece; a slope in narrow strips that follow it
      const n = p.y0 === p.y1 ? (this.senseiDark(x1) > 0 ? Math.max(1, Math.ceil((x1 - x0) / 60)) : 1) : Math.max(2, Math.ceil((x1 - x0) / 24));
      const w = (x1 - x0) / n;
      for (let i = 0; i < n; i++) {
        const xa = x0 + i * w, y = yAt(xa + w / 2);
        // (the burning village keeps its ground dark: only a little of the fire's light on it)
        // (Temple Road's last stretch: the sky's light gives way to the dark of the sensei's rock)
        const da = this.senseiDark(xa), db = this.senseiDark(xa + w);
        const ga = (this.env.palette.key === "village-fire" ? 0.12 : 0.3) * (1 - Math.max(da, db));
        if (ga > 0.005) {
          g.fillGradientStyle(col, col, col, col, ga, ga, 0, 0);
          g.fillRect(xa, y, w + 0.5, D);
        }
        // (Level 1, the burning village at night: the ground cool and blue under the moon)
        if (this.runOpts.level?.n === 1) {
          const c = 0x1c3466;
          g.fillGradientStyle(c, c, c, c, 0.42, 0.42, 0.22, 0.22);
          g.fillRect(xa, y - 1, w + 0.5, 1700);
        }
        if (da > 0 || db > 0) {
          const c = SENSEI_DARK, a0 = Math.min(1, da * 1.02), a1 = Math.min(1, db * 1.02);
          g.fillGradientStyle(c, c, c, c, a0, a1, a0, a1);
          g.fillRect(xa, y - 1, w + 0.5, 1700);
        }
      }
    }
  }

  /** How far (0…1) the ground at x has eased into its stage's colours. */
  private terrainK(p: Platform, x: number) {
    for (const c of this.sim.course.chunks) if (!this.stageStart.has(c.stage)) this.stageStart.set(c.stage, c.x0);
    const start = this.stageStart.get(p.stage);
    if (start === undefined || !isFinite(start) || p.stage === this.runStage) return 1;
    const k = Math.max(0, Math.min(1, (x - start) / 3400));
    return k * k * (3 - 2 * k);
  }

  /** for the freeze diary: how much the scene is drawing (objects on screen, vector drawing commands) */
  loadStats() {
    let objs = 0, gfx = 0;
    const walk = (o: Phaser.GameObjects.GameObject) => {
      objs++;
      const c = (o as unknown as { commandBuffer?: unknown[] }).commandBuffer;
      if (c) gfx += c.length;
      const l = (o as unknown as { list?: Phaser.GameObjects.GameObject[] }).list;
      if (l) for (const k of l) walk(k);
    };
    for (const o of this.children.list) walk(o);
    return { objs, gfx };
  }

  private runId = 0;
  /** the painted obstacles: made as they come on screen, lit with the characters, dropped behind */
  private syncObstacles() {
    if (this.painted || !ObstacleSprite.ready(this)) return;
    const left = this.camX - this.viewW * this.playerFrac - 300;
    const right = left + this.viewW + 700;
    const alive = this.sim.st.player.alive;
    for (const o of this.sim.course.obstacles) {
      if (o.x > right) break;
      if (o.x < left - 200 || this.obstacleSprites.has(o.id)) continue;
      // in the characters' layer (lit as they are, not graded into the night like the ground), behind them all
      const s = new ObstacleSprite(this, o);
      // (the Nightmare: the rocks, stumps and lanterns in the path are black shapes too, and 35% larger)
      if (this.nightmare) s.img.setTintFill(SIL.c).setScale(s.img.scaleX * 1.35, s.img.scaleY * 1.35);
      this.heroLayer.addAt(s.img, 0);
      this.obstacleSprites.set(o.id, s);
    }
    for (const [id, s] of this.obstacleSprites) {
      if (s.o.x < left - 400) {
        s.destroy();
        this.obstacleSprites.delete(id);
        continue;
      }
      if (alive) s.mend();
      s.update(this.t);
    }
  }

  private dropTerrain(id: number) {
    const t = this.terrain.get(id);
    if (!t) return;
    t.img.destroy();
    t.body?.destroy();
    if (t.ropes) for (const r of t.ropes) r.destroy();
    if (t.slot) {
      t.slot.tex.remove(t.frame!);
      t.slot.busy = false;
    } else if (t.key) freeTexture(this.textures, t.key);
    this.terrain.delete(id);
  }

  private platPool: { tex: Phaser.Textures.CanvasTexture; busy: boolean }[] = [];
  private platScratchC: HTMLCanvasElement | null = null;
  private platSlot() {
    let s = this.platPool.find((q) => !q.busy);
    if (!s) {
      // only grows past the usual handful in odd cases; each slot is made once and kept
      const key = `plat-slot-${this.platPool.length}`;
      let tex: Phaser.Textures.CanvasTexture;
      if (this.textures.exists(key)) tex = this.textures.get(key) as Phaser.Textures.CanvasTexture;
      else {
        const cv = document.createElement("canvas");
        cv.width = PLAT_W;
        cv.height = PLAT_H;
        cv.getContext("2d", { willReadFrequently: true });
        tex = this.textures.addCanvas(key, cv)!;
      }
      s = { tex, busy: false };
      this.platPool.push(s);
    }
    return s;
  }
  private platScratch() {
    if (!this.platScratchC) {
      this.platScratchC = document.createElement("canvas");
      this.platScratchC.width = PLAT_W;
      this.platScratchC.height = PLAT_H;
    }
    return this.platScratchC;
  }

  // ───────────────────────────── events → effects
  /** ground pieces on screen and pool size, for the crash log */
  groundAlive() {
    return `${this.terrain.size}/${this.platPool.length}`;
  }

  private onSimEvent(e: SimEvent) {
    // the crash log: everything that changes the duel or the world, not the frame-by-frame chatter
    if (!["kill", "jump", "land", "slash", "step", "whiff", "windup", "throw", "pthrow", "knives", "deflect", "weaponReady"].includes(e.type)) {
      const ex = e as unknown as Record<string, unknown>;
      crumb(`${e.type}${ex.mode ? " " + ex.mode : ""}${ex.stage !== undefined ? " stage " + ex.stage : ""}${ex.id !== undefined ? " " + ex.id : ""}`);
    }
    const sim = this.sim;
    const p = sim.st.player;
    const pal = this.palOf(sim.st.stage);
    switch (e.type) {
      case "jump":
        this.puff(e.x, e.y, 4, pal);
        break;
      // the sensei: the blow on Aki (a red flash and a long hold), the souls arriving (a white one), the Oni
      // (red), smoke where he vanishes and comes out
      case "fslay":
        this.flash.setFillStyle(0xb01818).setAlpha(0.55);
        this.freeze = Math.max(this.freeze, 0.3);
        this.shake = Math.max(this.shake, 0.2);
        break;
      case "fstage":
        if (e.stage === "p2") {
          this.flash.setFillStyle(0xfff6e0).setAlpha(0.85);
          this.shake = Math.max(this.shake, 0.25);
        } else if (e.stage === "oni" || e.stage === "hybrid") {
          this.flash.setFillStyle(0xd8261e).setAlpha(0.45);
          this.shake = Math.max(this.shake, 0.3);
        }
        break;
      case "ftele":
        this.puffAt(e.x, this.groundY(e.x) - 60, 7, 0x140a1c);
        break;
      case "fhit": {
        const y = this.groundY(e.x) - e.y;
        if (e.blocked) {
          if (sim.st.fight?.foe === "grave") this.hitFx(2, e.x, y, 0.5, 0.3);
          this.burst(e.x, y, 8, 0xeef6ff);
          this.sfx(e.x, y - 40, "BLOCK", "#eef6ff", "#2a4a7a", 0.5);
        } else {
          this.burst(e.x, y, e.dmg >= 8 ? 22 : 12, e.by === "k" ? 0xffd27a : 0xff5a4a);
          if (e.by === "k") this.skyFlinch = true;
          // (his katana through the duel's opponent: the fight holds still for the panel like everything else)
          if (e.by === "k" && (e.move === "light1" || e.move === "light2" || e.move === "jslash") && sim.st.fight?.phase === "fight" && sim.st.fight.foe === "ronin") this.maybePanel(sim);
          const word = e.move === "jslash" || e.move === "ndive" ? "SLASH!" : e.move === "nkick" || e.move === "njkick" ? "WHAM!" : e.move === "nslide" ? "SWEEP!" : e.move === "chain" ? "GET OVER HERE!" : e.move === "nkunai" ? "THUNK" : "SHIK!";
          this.sfx(e.x, y - 50, word, e.by === "k" ? "#ffe9b0" : "#ffd0c8", e.by === "k" ? "#7a1a12" : "#3a0a08", e.dmg >= 8 || e.move === "chain" ? 0.9 : 0.6);
          this.freeze = Math.max(this.freeze, e.dmg >= 8 ? 0.07 : 0.035);
          // the Gravekeeper's fight: Kage's cut lands with a hold and its own flash; a blow of the giant's with the club burst
          if (sim.st.fight?.foe === "grave") {
            if (e.by === "k") {
              this.freeze = Math.max(this.freeze, 0.055);
              this.hitFx(1, e.x, y, 0.62, 0.32);
            }
          }
          this.shake = Math.max(this.shake, e.dmg >= 8 ? 0.14 : 0.06);
          if (e.by === "n") this.bossFlash = 0;
          else this.bossFlash = 0.06;
        }
        break;
      }
      case "fquake":
        this.shake = Math.max(this.shake, 0.3);
        break;
      case "fstun":
        // the shards break his attack: he reels, dazed
        this.sfx(e.x, this.groundY(e.x) - 330, "STUNNED!", "#fff6dc", "#c2410c", 0.8);
        this.shake = Math.max(this.shake, 0.18);
        break;
      case "fstomp":
        // a heavy footfall: the ground jolts, dust kicks up off his foot
        this.shake = Math.max(this.shake, 0.05);
        this.puff(e.x, this.groundY(e.x), 4, this.palOf(this.sim.st.stage));
        break;
      case "fsummon":
        this.shake = Math.max(this.shake, 0.12);
        break;
      case "fminion":
        this.burst(e.x, this.groundY(e.x) - 50, e.dead ? 18 : 10, 0x7ff6ff);
        if (e.dead) this.sfx(e.x, this.groundY(e.x) - 90, "SHIK!", "#dffcff", "#0a3a44", 0.6);
        break;
      case "fphase":
        if (e.phase === "finisher") {
          this.slowmo = Math.max(this.slowmo, 1.2);
          this.shake = 0.25;
        }
        break;
      case "pickup":
        this.burst(e.x + 10, e.y - 40, 26, 0xbfeaff);
        this.sfx(e.x + 20, e.y - 90, "CHING!", "#e6f6ff", "#2a6ab0", 0.8);
        break;
      case "gust":
        this.sfx(p.x + 140, p.y - 120, "WHOOOSH", "#eef6ff", "#2a4a7a", 0.7);
        break;
      case "bossLand":
        this.puff(e.x, e.y, 10, pal);
        this.shake = Math.max(this.shake, 0.12);
        break;
      case "dodgeStep":
        this.puff(p.x, p.y, 3, pal);
        break;
      case "land":
        if (e.impact > 500) this.puff(e.x, e.y, 6, pal);
        if (e.impact > 700) this.sfx(e.x - 30, e.y - 10, "THUD", "#fff0d8", "#0a2a8a", 0.6);
        break;
      case "slash":
        this.trail = [];
        this.anim.swordOut = 0.42;
        if (!sim.st.duel?.boss && e.n % 3 === 1) this.sfx(p.x + 60, p.y - 75, "SHNK!", "#ffffff", "#2ae6ff", 0.6);
        break;
      case "shatter":
        this.rockFx.burst(e.x, e.y, e.r > 12 ? 14 : 7, e.r > 12 ? 1.2 : 0.7);
        this.sfx(e.x, e.y - 20, "KRAK!", "#ffd21e", "#ff3a14", 0.5);
        break;
      case "slam":
        this.rockFx.burst(e.x, e.y, 18, 1.4);
        for (let i = 1; i < 5; i++) this.rockFx.burst(e.x - i * 40, this.groundY(e.x - i * 40), 3, 0.6);
        this.shake = 0.22;
        this.sfx(e.x - 30, e.y - 70, "DOOM!", "#ffffff", "#ff3a14", 0.9);
        break;
      case "ehit":
        this.rockFx.burst(e.x - 10, e.y - 80, 14, 1);
        this.shake = 0.1;
        this.flash.setFillStyle(0xff3a14).setAlpha(0.1);
        this.sfx(e.x, e.y - 120, "KRAK!", "#ffd21e", "#ff3a14", 0.8);
        break;
      case "rthrow":
        if (e.kind === "boulder") this.rockFx.burst(e.x + 10, e.y + 10, 6, 0.6, false);
        break;
      case "shards":
        // (the shards free of charges launch without a "weapon" event: his gesture all the same)
        if (e.phase === "launch" && !(this.armsUse && this.t - this.armsUse.t0 < 0.1)) this.armsUse = { kind: "obsidian-shards", t0: this.t };
        if (e.phase === "hit") {
          this.rockFx.burst(e.x, e.y, 10, 0.9);
          this.flash.setFillStyle(0xff3a14).setAlpha(0.08);
        }
        break;
      // the ghost army: hits, blows and the dead dissolving, kept light (dozens of them; nothing may hide the fight)
      case "gwind":
        break;
      case "ghit": {
        const S = GHOST[e.ghost];
        const y = p.y - S.height * 0.55;
        this.sparks(e.x - S.half, y, S.armor ? 10 : 6, S.armor ? 0xffe2a0 : 0xd8f6ff);
        if (S.armor && e.by === "slash") this.sfx(e.x, y - 40, "KLANK", "#ffe9b0", "#5a2a0a", 0.45);
        this.shake = Math.max(this.shake, 0.02);
        break;
      }
      case "gdie":
        this.hordeView?.dissipate(e.x, p.y, e.ghost);
        break;
      case "gstrike":
        if (e.landed) this.cut(p.x + 14, p.y - 60, 0xff5a6a);
        break;
      case "hordeEnd":
        this.sfx(p.x + 170, p.y - 170, "THE ARMY HALTS", "#fff6dc", "#b01818", 0.7);
        break;
      case "hordeSurge":
        // the last ten seconds: the dead pour in
        this.sfx(p.x + 170, p.y - 190, "THE DEAD SURGE!", "#fff6dc", "#b01818", 0.9);
        this.shake = Math.max(this.shake, 0.35);
        this.flash.setFillStyle(0xb01818).setAlpha(0.22);
        break;
      case "kill": {
        if (sim.st.horde) {
          const S = GHOST[sim.st.horde.ghosts.find((g) => g.x === e.x)?.type ?? "agile"];
          this.cut(e.x, e.y - S.height * 0.5, 0xeaffff);
          this.popup(e.x, e.y - S.height - 16, e.combo > 1 ? `+${e.points}  ×${e.combo}` : `+${e.points}`);
          if (e.combo % 4 === 1) this.sfx(e.x + 10, e.y - S.height * 0.7, ["SHHK!", "ZAK!", "SHING!"][e.combo % 3], "#e8fbff", "#2a6ab0", 0.6);
          this.shake = Math.max(this.shake, 0.03);
          break;
        }
        // the rock creatures come apart (their own collapse is drawn; this is the debris)
        if (e.kind === "colossus") {
          this.rockFx.burst(e.x, e.y - 70, 30, 1.6);
          this.shake = 0.25;
        } else if (e.kind === "crawler") this.rockFx.burst(e.x, e.y - 14, 12, 0.9);
        // (only men-at-arms like the one in the paintings: the swordsmen and torch-bearers, the archers, the
        // village's fire-throwers; not the knife-thrower, the monks or the rock creatures)
        if (e.katana && (e.kind === "sword" || e.kind === "archer" || (e.kind === "knife" && this.burning))) this.maybePanel(sim);
        this.burst(e.x, e.y - 40, 30);
        this.cut(e.x, e.y - 36);
        this.shake = 0.08;
        // (kills come several a second on the fast levels: a white flash on each strobes the whole screen,
        // so only the first of a quick run of kills flashes, and gently)
        if (this.t - this.lastKillFlash > 0.6) {
          this.flash.setFillStyle(0xffffff).setAlpha(0.08);
          this.lastKillFlash = this.t;
        }
        this.popup(e.x, e.y - 92, e.combo > 1 ? `+${e.points}  COMBO ×${e.combo}` : `+${e.points}`);
        this.sfx(e.x + 10, e.y - 60, ["SHHK!", "ZAK!", "SHING!"][e.combo % 3], "#ffd21e", "#ff2a8a");
        this.punch = Math.max(this.punch, 0.2);
        // a long combo: the scenery drops away into a halftone wall for a beat (every tenth, and never twice
        // within a few seconds: back to back at speed it reads as the screen flickering)
        if (e.combo >= 10 && e.combo % 10 === 0 && this.t - this.lastFlood > 8) {
          this.lastFlood = this.t;
          const sp = this.toScreen(e.x, e.y - 40);
          this.floodFrame(0.32, 1, sp.x, sp.y);
        }
        break;
      }
      case "death":
        if (e.cause === "rock") {
          let near: ObstacleSprite | null = null;
          for (const o of this.obstacleSprites.values()) if (!near || Math.abs(o.o.x - p.x) < Math.abs(near.o.x - p.x)) near = o;
          near?.smash(this.t);
        }
        this.shake = 0.18;
        this.slowmo = e.cause === "fall" ? 0 : 0.7;
        this.flash.setFillStyle(e.cause === "fall" ? 0x000000 : 0xffffff).setAlpha(e.cause === "fall" ? 0.0 : 0.3);
        if (e.cause !== "fall") this.cut(p.x, p.y - 40, 0xffffff);
        break;
      case "stage":
        this.env.begin(e.stage);
        break;
      case "clash": {
        this.sparks(e.x, e.y, 22, 0xfff3c4);
        this.burst(e.x, e.y, 46, 0xffffff);
        this.flash.setFillStyle(0xffffff).setAlpha(0.28);
        this.shake = 0.12;
        this.popup(e.x, e.y - 50, "PARRY!");
        this.impactFrame(0.06);
        this.sfx(e.x, e.y - 30, "CLANG!", "#ffffff", "#ff2a3a", 1.1);
        this.punch = Math.max(this.punch, 0.6);
        {
          const sp = this.toScreen(e.x, e.y);
          this.floodFrame(0.24, 0, sp.x, sp.y);
        }
        break;
      }
      case "evade":
        this.popup(p.x + 30, p.y - 110, "DODGED!");
        break;
      case "early":
        this.popup(p.x + 20, p.y - 100, "TOO EARLY!");
        break;
      case "guard":
        this.sparks(e.x, e.y, 6, 0xffffff);
        break;
      case "deflect":
        this.sparks(e.x, e.y, 8, 0xffffff);
        this.popup(e.x, e.y - 30, "+20");
        break;
      case "bossHit": {
        this.cut(e.x, e.y, 0xffffff);
        this.burst(e.x, e.y, 40, 0xff3d6a);
        this.sparks(e.x, e.y, 14, 0xff5a4a);
        this.bossFlash = 0.16;
        this.shake = 0.1;
        this.flash.setFillStyle(0xffffff).setAlpha(0.16);
        this.popup(e.x, e.y - 70, `-${e.dmg % 1 ? e.dmg.toFixed(1) : e.dmg}`);
        this.sfx(e.x, e.y - 40, "KRAK!", "#ff2a3a", "#ffd21e", 1.1);
        this.punch = Math.max(this.punch, 0.7);
        break;
      }
      case "bossBreak":
        this.popup(p.x + 120, p.y - 140, e.how === "odachi" ? "GUARD BROKEN!" : "DRAGGED IN!");
        this.shake = 0.14;
        break;
      case "bossPhase":
        this.shake = 0.22;
        this.flash.setFillStyle(0xd03a2a).setAlpha(0.22);
        this.popup(p.x + 150, p.y - 150, e.phase === 2 ? "PHASE II!" : "PHASE III!");
        {
          const bb = this.sim.st.duel?.boss;
          const sp = this.toScreen(p.x + (bb?.rel ?? 200), p.y - 50);
          this.floodFrame(0.55, 1, sp.x, sp.y);
        }
        break;
      case "finisher": {
        this.popup(e.x, e.y - 150, "FINISH!");
        this.slowmo = 1.5;
        this.letterK = 1;
        this.bigSlash = 1;
        this.shake = 0.3;
        this.flash.setFillStyle(0xffffff).setAlpha(0.7);
        this.impactFrame(0.16);
        this.cut(e.x, e.y - 60, 0xffffff);
        this.sparks(e.x, e.y - 60, 30, 0xffe2b0);
        this.sfx(e.x, e.y - 110, "ZANNN!", "#ffffff", "#ff2a3a", 1.6);
        {
          const sp = this.toScreen(e.x, e.y - 60);
          this.floodFrame(0.7, 0, sp.x, sp.y);
        }
        break;
      }
      case "bossEnter":
        // a standing duel has no splash: she is simply there, up on the rock ahead
        if (!this.runOpts.level?.standDuel) this.showReveal(e.id);
        break;
      case "epilogue":
        // the old man waits a little beyond where KAGE will stop — only at the end of his own road
        if (this.runOpts.level?.epilogue?.who !== "sensei") break;
        this.senseiX = e.stop + 120;
        if (!this.textures.exists("sensei-mountain")) {
          this.load.image("sensei-mountain", "art/sensei-mountain2.webp");
          this.load.start();
        }
        this.senseiStop = 0;
        break;
      case "phurt":
        this.sfx(p.x, p.y - 80, "UGH!", "#ffffff", "#b01818", 0.8);
        this.flash.setFillStyle(0xb01818).setAlpha(sim.st.horde ? 0.24 : 0.38);
        this.shake = sim.st.horde ? 0.08 : 0.16;
        this.cut(p.x, p.y - 40, 0xff6a5a);
        break;
      case "weapon":
        if (e.kind === "odachi") this.puff(p.x + 40, p.y, 3, pal);
        this.armsUse = { kind: e.kind, t0: this.t };
        break;
      case "stuck":
        for (let i = 0; i < 5; i++) this.particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 160, life: 0.3, max: 0.3, r: 1.6, color: 0xffffff, g: 600, kind: "dot" });
        break;
    }
    this.hooks.onEvent(e, sim);
  }

  private puff(x: number, y: number, n: number, pal: Palette) {
    const c = Phaser.Display.Color.HexStringToColor(pal.fog).color;
    for (let i = 0; i < n; i++) {
      this.particles.push({ x: x + (Math.random() - 0.5) * 14, y: y - 2, vx: (Math.random() - 0.6) * 90, vy: -Math.random() * 40, life: 0.45, max: 0.45, r: 4 + Math.random() * 5, color: c, g: 0, kind: "puff" });
    }
  }

  private burst(x: number, y: number, r: number, color = 0xffe62a) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.32, max: 0.32, r, color, g: 0, kind: "burst", a: Math.random() * 6 });
  }

  private cut(x: number, y: number, color = 0xffffff) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.28, max: 0.28, r: 0, color, g: 0, kind: "cut", a: -0.6 + Math.random() * 0.3 });
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 120 + Math.random() * 260;
      this.particles.push({ x, y, vx: Math.cos(a) * s + 80, vy: Math.sin(a) * s - 60, life: 0.5, max: 0.5, r: 1.5 + Math.random() * 2.5, color: i % 3 === 0 ? 0xffffff : 0x0a0b10, g: 900, kind: "dot" });
    }
  }

  private sparks(x: number, y: number, n: number, color: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 160 + Math.random() * 380;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: 0.35 + Math.random() * 0.2, max: 0.5, r: 1.2 + Math.random() * 1.8, color: i % 3 ? color : 0xffffff, g: 700, kind: "dot" });
    }
  }

  private dropBoss() {
    this.bossView?.destroy();
    this.bossView = null;
    this.bossSprite?.destroy();
    this.bossSprite = null;
    this.graveField?.destroy();
    this.graveField = null;
    for (const b of Object.values(this.badges)) b.setVisible(false);
  }

  private drawLetterbox(dt: number) {
    this.letterK = Math.max(0, this.letterK - dt * 0.45);
    const W = this.scale.width, H = this.scale.height;
    const h = H * 0.1 * Math.min(1, this.letterK * 2.5);
    this.letterbox[0].setVisible(h > 0.5).setSize(W, h).setPosition(0, 0);
    this.letterbox[1].setVisible(h > 0.5).setSize(W, h).setPosition(0, H - h);
  }

  /** The boss, its telegraphs, its zones and the duel's light. */
  private drawDuel(dt: number) {
    const sim = this.sim;
    const st = sim.st;
    const b = st.duel?.boss ?? null;
    const fx = this.fx;
    for (const k of Object.keys(this.badges)) this.badges[k].setVisible(false);
    if (!b) {
      if (this.bossView) this.dropBoss();
      return;
    }
    if (!this.bossView || this.bossView.id !== b.id) {
      this.dropBoss();
      this.bossView = new BossView(this, this.worldLayer, b.id, this.worldLayer.getIndex(this.actors));
    }
    const f = sim.bossFeet(b);
    const pal = this.env.palette;
    const light = lerpColor(0xffffff, pal.lightOver, 0.28);
    this.bossFlash = Math.max(0, this.bossFlash - dt);
    const sdt = dt * (this.slowmo > 0 ? 0.35 : 1);
    // smoke when she vanishes or reappears
    if (b.hidden !== this.bossHidden) {
      this.bossHidden = b.hidden;
      this.puffAt(f.x, f.y - 40, 14, 0x2a2436);
      // a dimensional glitch: she tears out of (or back into) the page
      this.glitch = { t: 0, x: f.x, y: f.y, seed: Math.random() * 1000 };
    }
    if (this.glitch) {
      const gl = this.glitch;
      gl.t += dt;
      if (gl.t > 0.34) this.glitch = null;
      else {
        const k = 1 - gl.t / 0.34;
        const step = Math.floor(gl.t * 12);
        const rnd = (i: number) => { const v = Math.sin((gl.seed + i * 37.1 + step * 11.7) * 12.9898) * 43758.5453; return v - Math.floor(v); };
        const hgt = DUEL.body.height + 30;
        for (let i = 0; i < 7; i++) {
          const y0 = gl.y - hgt + (i * hgt) / 7, sh = hgt / 7;
          const dx = (rnd(i) - 0.5) * 46;
          const w = 22 + rnd(i + 9) * 40;
          // misregistered colour plates of her silhouette, sliced and shifted
          fx.fillStyle(0xff2a8a, 0.75 * k).fillRect(gl.x + dx - w / 2 + 4, y0, w, sh - 1);
          fx.fillStyle(0x2ae6ff, 0.7 * k).fillRect(gl.x + dx - w / 2 - 4, y0 + 1, w, sh - 1);
          fx.fillStyle(0x0a0b10, 0.85 * k).fillRect(gl.x + dx - w / 2, y0 + 2, w * 0.7, sh - 4);
          // torn strips of paper
          if (rnd(i + 20) < 0.5) {
            const tw = 30 + rnd(i + 30) * 50, tx = gl.x + (rnd(i + 40) - 0.5) * 90;
            const pts: { x: number; y: number }[] = [];
            for (let j = 0; j <= 6; j++) pts.push({ x: tx + (j / 6) * tw, y: y0 + (rnd(i * 7 + j) - 0.5) * 6 });
            for (let j = 6; j >= 0; j--) pts.push({ x: tx + (j / 6) * tw, y: y0 + sh + (rnd(i * 7 + j + 50) - 0.5) * 6 });
            fx.fillStyle(0xfff2d8, 0.95 * k).fillPoints(pts, true);
            fx.lineStyle(1.6, 0x0a0b10, k).strokePoints(pts, true);
          }
        }
      }
    }
    this.bossView.update2(b, f.x, f.y, this.t, sdt, 0xffffff, this.bossFlash > 0 ? 1 : 0, (x) => this.groundY(x));
    // the illustrated boss is what you see; the rig keeps running hidden underneath
    if (b.id === "sensei") this.bossView.setVisible(false);
    else if (!this.bossSprite && b.id === "gravekeeper" && GraveSprite.ready(this)) this.bossSprite = new GraveSprite(this, this.heroLayer);
    else if (!this.bossSprite && b.id !== "gravekeeper" && BossSprite.ready(this, b.id)) this.bossSprite = new BossSprite(this, this.heroLayer, b.id);
    if (this.bossSprite) {
      const bs = this.bossSprite;
      const fn = this.sim.st.fight?.n;
      const fs = this.sim.st.fight;
      if (fn && fs && bs instanceof GraveSprite) bs.setDamage(fn.hp / Math.max(1, fs.nMax), fn.state === "dead");
      if (fn) bs.updateFight({ ...fn, dur: fn.span }, f.x, f.y, { dt: sdt, reel: this.bossFlash > 0, silhouette: CharacterView.silhouette });
      else bs.update(b, f.x, f.y, { dt: sdt, reel: this.bossFlash > 0, silhouette: CharacterView.silhouette });
      this.bossView.setVisible(false);
      const cue = bs.strike;
      if (cue && cue.k > 0) {
        // the blade made readable at gameplay scale: a bright smear shaped by the attack
        const dir = b.facing > 0 ? 1 : -1;
        const H = bs.art.world;
        const smear = (pts: { x: number; y: number }[], w: number) => {
          fx.lineStyle(w + 4, 0xff3d8b, 0.5 * cue.k).strokePoints(pts.map((q) => ({ x: q.x + 3, y: q.y + 2 })), false);
          fx.lineStyle(w + 4, 0x2ee6ff, 0.45 * cue.k).strokePoints(pts.map((q) => ({ x: q.x - 2, y: q.y - 2 })), false);
          fx.lineStyle(w, 0xfff6dc, 0.95 * cue.k).strokePoints(pts, false);
        };
        const arc = (cx: number, cy: number, R: number, a0: number, a1: number) => {
          const pts: { x: number; y: number }[] = [];
          for (let i = 0; i <= 12; i++) { const a = a0 + ((a1 - a0) * i) / 12; pts.push({ x: cx + Math.cos(a) * R * dir, y: cy + Math.sin(a) * R }); }
          return pts;
        };
        if (cue.style === "thrust") smear([{ x: f.x + dir * 10, y: f.y - H * 0.45 }, { x: f.x + dir * H * 0.95, y: f.y - H * 0.42 }], 7);
        else if (cue.style === "low") smear([{ x: f.x + dir * 6, y: f.y - 14 }, { x: f.x + dir * H * 0.9, y: f.y - 10 }], 6);
        else if (cue.style === "overhead") smear(arc(f.x + dir * 18, f.y - H * 0.45, H * 0.5, -1.5, 0.9), 8);
        else smear(arc(f.x + dir * 14, f.y - H * 0.45, H * 0.42, -1.1, 0.8), 6);
      }
    }
    // ground shadow
    const gy = f.y + b.air;
    if (!b.hidden) {
      fx.fillStyle(0x000000, 0.28 * Math.max(0.2, 1 - b.air / 260));
      fx.fillEllipse(f.x, gy + 1, 70 * (1 - Math.min(0.5, b.air / 400)), 9);
    }
    const head = f.y - DUEL.body.height - 34;
    // telegraph: the button to press, in a pill, with a bar that empties as the moment nears
    const badge = (k: "slash" | "jump" | "sprint" | "dodge" | "open" | "ready", wx: number, wy: number, frac: number, color: number, pulse = 0) => {
      // drawn in screen space so the print pass never touches it
      const ui = this.uiG;
      const d = this.dpr;
      const sp0 = this.toScreen(wx, wy);
      // never under the HUD's health bars
      const x = sp0.x, y = Math.max(sp0.y, 125 * d);
      const tx = this.badges[k];
      const sc = d * (1 + pulse * 0.1);
      tx.setVisible(true).setPosition(x, y).setColor(`#${color.toString(16).padStart(6, "0")}`).setScale(sc);
      const w = tx.width * sc + 22 * d, h = 30 * d;
      ui.fillStyle(0x0a0b10, 0.88).fillRoundedRect(x - w / 2, y - h / 2, w, h, 8 * d);
      ui.lineStyle(2.5 * d, color, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 8 * d);
      const f = Math.max(0, Math.min(1, frac));
      ui.fillStyle(0x0a0b10, 0.88).fillRect(x - w / 2, y + h / 2 + 4 * d, w, 5 * d);
      ui.fillStyle(color, 1).fillRect(x - w / 2, y + h / 2 + 4 * d, w * f, 5 * d);
    };
    const COLOR = { slash: 0xff5a46, jump: 0xffc94a, sprint: 0x6ec3ff };

    if (b.mode === "attack" && b.attack) {
      const a = attackOf(b)!;
      const T = b.t / b.scale;
      if (b.resolved < a.strikes.length) {
        const ts = a.strikes[b.resolved];
        const lead = (ts - T) * b.scale;
        const total = (ts - (b.resolved ? a.strikes[b.resolved - 1] : 0)) * b.scale;
        // READY while the attack winds up; the action word lights up exactly when pressing it will count
        const goAt = a.counter === "slash" ? DUEL.parryLead : a.counter === "jump" ? 0.55 : 99;
        // standing duels: the sprint button is a dodge, live in the half-second before the blow
        const live = a.counter === "sprint" ? (b.stand ? lead <= 0.5 : !!b.zone) : lead <= goAt;
        const pulse = live ? 0.5 + 0.5 * Math.sin(this.t * 30) : 0;
        const bx = b.hidden ? st.player.x + 60 : f.x;
        const word = b.stand && a.counter === "sprint" ? "dodge" : a.counter;
        badge(live ? word : "ready", bx, b.hidden ? st.player.y - 150 : head, lead / Math.max(0.01, total), live ? COLOR[a.counter] : 0x9a9ab0, pulse);
        // which way she is coming from (towards him)
        const dir = b.stand ? (b.rel >= 0 ? 1 : -1) : 1;
        if (a.counter === "jump" && lead < 0.45) {
          // the low blade's path at shin height
          const y = this.groundY(st.player.x) - 14;
          const k = 1 - Math.max(0, lead) / 0.45;
          fx.lineStyle(3, COLOR.jump, 0.85 * k);
          fx.lineBetween(f.x - 30 * dir, y, f.x - (30 + 220 * k) * dir, y);
          fx.lineStyle(1.4, 0xffffff, 0.8 * k);
          fx.lineBetween(f.x - 30 * dir, y - 1, f.x - (30 + 160 * k) * dir, y - 1);
        }
        if (a.counter === "slash" && lead < 0.3 && lead > -0.1) {
          drawGlint(fx, f.x - 34 * dir, f.y - 70, 16, 0xffffff, 0.6 + 0.4 * Math.sin(this.t * 50));
        }
        if (b.stand) this.drawStandThreat(b, a.id, T, lead);
      }
      // sprint attacks: the ground that will be struck, and what is coming down on it
      if (b.zone) {
        const z = b.zone;
        const left = Math.max(0, (z.strike - T) * b.scale);
        const total = Math.max(0.01, (z.strike - (a.zone?.from ?? 0)) * b.scale);
        const k = 1 - left / total;
        const gyz = this.groundY((z.x0 + z.x1) / 2);
        fx.fillStyle(0xd02a20, 0.18 + 0.2 * k);
        fx.fillRect(z.x0, gyz - 8, z.x1 - z.x0, 10);
        fx.lineStyle(2, 0xff5a46, 0.9);
        fx.lineBetween(z.x0, gyz - 8, z.x0, gyz + 2);
        fx.lineBetween(z.x1, gyz - 8, z.x1, gyz + 2);
        for (let x = z.x0 + 8; x < z.x1; x += 16) {
          fx.lineStyle(1.6, 0xff8a6a, 0.55);
          fx.lineBetween(x, gyz + 2, x + 8, gyz - 8);
        }
        // the edge you must clear, marked with the sprint glyph colour
        fx.lineStyle(3, COLOR.sprint, 0.95);
        fx.lineBetween(z.x1, gyz - 30, z.x1, gyz + 2);
        fx.fillStyle(COLOR.sprint, 0.95).fillTriangle(z.x1, gyz - 30, z.x1 + 12, gyz - 25, z.x1, gyz - 20);
        if (z.look === "kunai") {
          // a fan of blades arcing down onto the marked ground
          const n = 7;
          for (let i = 0; i < n; i++) {
            const tx = z.x0 + ((i + 0.5) / n) * (z.x1 - z.x0);
            const sx = f.x - 10, sy = f.y - 80;
            const u = Math.max(0, Math.min(1, k * 1.05 - i * 0.02));
            const x = sx + (tx - sx) * u, y = sy + (gyz - 6 - sy) * u - Math.sin(u * Math.PI) * 120;
            const ang = Math.atan2((gyz - sy) - Math.cos(u * Math.PI) * 120 * Math.PI, tx - sx);
            fx.fillStyle(0xfff6e0, 0.3).fillCircle(x, y, 8);
            fx.lineStyle(2.4, 0xdfe5ee, 1);
            fx.lineBetween(x, y, x - Math.cos(ang) * 14, y - Math.sin(ang) * 14);
          }
        } else if (z.look === "slam") {
          const cx = (z.x0 + z.x1) / 2;
          fx.fillStyle(0x000000, 0.25 + 0.3 * k).fillEllipse(cx, gyz, 60 + 80 * k, 10 + 6 * k);
        } else {
          fx.lineStyle(2.5, 0xb070ff, 0.7 * k);
          fx.lineBetween(z.x0, gyz - 40, z.x0 + (z.x1 - z.x0) * k, gyz - 40);
        }
      }
    } else if (b.mode === "open") {
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 18);
      fx.lineStyle(3, 0xffd36a, 0.6 + 0.4 * pulse);
      fx.strokeEllipse(f.x, gy, 90, 16);
      badge("open", f.x, head, 1 - b.t / DUEL.vuln[b.phase - 1], 0xffd36a, pulse);
    }
    // the finishing cut: a huge ink stroke across the boss
    if (this.bigSlash > 0) {
      this.bigSlash = Math.max(0, this.bigSlash - dt * 1.6);
      const k = this.bigSlash;
      const len = 420 * (1.2 - k * 0.2);
      const w = 10 * k;
      const cx = f.x, cy = f.y - 60;
      fx.fillStyle(0xffffff, Math.min(1, k * 1.5));
      fx.fillPoints([{ x: cx - len, y: cy + len * 0.35 }, { x: cx, y: cy - w }, { x: cx + len, y: cy - len * 0.35 }, { x: cx, y: cy + w }], true);
    }
  }

  /** Standing duel: what is coming at him (the kunai fan, the shadow of a falling strike). */
  private drawStandThreat(b: NonNullable<Sim["st"]["duel"]>["boss"] & object, id: string, T: number, lead: number) {
    const fx = this.fx, st = this.sim.st, p = st.player;
    const f = this.sim.bossFeet(b);
    if (id === "kunai") {
      // three kunai from her hand to him: head, chest, hips; they arrive as the blow lands
      const t0 = 0.66, t1 = 1.12;
      if (T < t0 || T > t1 + 0.35) return;
      const dodged = st.t - st.lastDodge <= 0.9;
      for (let i = 0; i < 3; i++) {
        const u = Math.min(1.6, (T - t0 - i * 0.04) / (t1 - t0));
        if (u <= 0) continue;
        const sx = f.x - Math.sign(b.rel || 1) * 18, sy = f.y - 64;
        const tx = p.x, ty = p.y - [62, 44, 24][i];
        // past him if he dodged; otherwise they end at him
        const uu = dodged ? u : Math.min(1, u);
        const x = sx + (tx - sx) * uu, y = sy + (ty - sy) * uu;
        const ang = Math.atan2(ty - sy, tx - sx);
        const c = Math.cos(ang), sn = Math.sin(ang);
        fx.lineStyle(1.2, 0xffffff, 0.5).lineBetween(x - c * 16, y - sn * 16, x - c * 46, y - sn * 46);
        fx.fillStyle(0xfff6e0, 0.3).fillCircle(x, y, 9);
        fx.fillStyle(0x30343d, 1).fillPoints([{ x: x + c * 12, y: y + sn * 12 }, { x: x - sn * 3.4, y: y + c * 3.4 }, { x: x + sn * 3.4, y: y - c * 3.4 }], true);
        fx.fillStyle(0xeef3fa, 1).fillPoints([{ x: x + c * 11, y: y + sn * 11 }, { x: x - sn * 2, y: y + c * 2 }, { x, y }], true);
        fx.lineStyle(2.4, 0x0a0b10, 1).lineBetween(x, y, x - c * 9, y - sn * 9);
        fx.lineStyle(1.4, 0xd0302a, 1).strokeCircle(x - c * 11, y - sn * 11, 2.2);
      }
    } else if (id === "dive" && lead < 0.75 && lead > -0.05) {
      // her shadow on the snow where she will come down
      const k = 1 - Math.max(0, lead) / 0.75;
      const gy = this.groundY(p.x);
      fx.fillStyle(0x000000, 0.18 + 0.3 * k).fillEllipse(p.x, gy, 40 + 50 * k, 7 + 4 * k);
      fx.lineStyle(2, 0x6ec3ff, 0.8 * k).strokeEllipse(p.x, gy, 50 + 60 * k, 10 + 5 * k);
    }
  }

  /**
   * Shadows on the Gravekeeper's stone (the light is the sky's red glow, high and a little behind them): a soft dark
   * pool under each of them, always on the ground. Off the ground it shrinks, pales and slides a little away from
   * the light as the body rises (a higher body throws a smaller, fainter, further shadow), and returns as he lands.
   */
  private shadowG: Phaser.GameObjects.Graphics | null = null;
  private drawShadows(f: typeof this.sim.st.fight) {
    if (!this.graveGround) {
      this.shadowG?.clear();
      return;
    }
    if (!this.shadowG || !this.shadowG.scene) {
      this.shadowG = this.add.graphics();
      // just above the painted ground, below everyone
      this.worldLayer.addAt(this.shadowG, this.worldLayer.getIndex(this.graveGround) + 1);
    }
    const g = this.shadowG;
    g.clear();
    if (!f) return;
    const blob = (x: number, air: number, w: number, a: number) => {
      const k = 1 / (1 + Math.max(0, air) / 220);
      const sx = x - 0.14 * Math.max(0, air) - w * 0.04;
      const y = this.groundY(sx);
      const ww = w * (0.55 + 0.45 * k), hh = Math.max(4, ww * 0.13);
      const al = a * k * k;
      // a soft edge: three nested pools, darkest at the core
      g.fillStyle(0x0a0310, al * 0.35).fillEllipse(sx, y + 1, ww * 1.25, hh * 1.5);
      g.fillStyle(0x0a0310, al * 0.5).fillEllipse(sx, y + 1, ww, hh * 1.15);
      g.fillStyle(0x050108, al * 0.7).fillEllipse(sx, y + 1, ww * 0.62, hh * 0.75);
    };
    const { k, n } = f;
    // the giant: a broad, heavy pool (his feet are planted wide); he fades with his ash
    const nd = n.state === "dead" ? Math.max(0, 1 - n.t / 3.2) : 1;
    if (f.foe === "grave") blob(n.x, n.air, 250, 0.75 * nd);
    else blob(n.x, n.air, 90, 0.7);
    blob(k.x, k.air, 82, k.state === "dead" ? 0.4 : 0.7);
    // the dead climbing out (their shadows grow as they rise) and fading with their smoke
    for (const m of f.mins) {
      const rise = m.state === "rise" ? Math.min(1, m.t / 0.9) : 1;
      const fade = m.state === "dead" ? Math.max(0, 1 - m.t / 0.8) : 1;
      if (rise * fade > 0.02) blob(m.x, 0, 70 * rise, 0.55 * rise * fade);
    }
  }

  /**
   * Impact frames (public/art/grave-hits-v1.webp, 6 × 3 cells of 256: the club landing on stone, KAGE's cut, a
   * clash), each played out where it lands; with the hit-stop, they are what makes a blow feel heavy.
   */
  private impacts: { img: Phaser.GameObjects.Sprite; row: number; t: number; dur: number }[] = [];
  private hitFx(row: number, x: number, y: number, scale: number, dur: number) {
    if (!this.textures.exists("grave-hits")) return;
    const img = this.add.sprite(x, y, "grave-hits", row * 6).setOrigin(0.5, row === 0 ? 0.82 : 0.5).setScale(scale).setFlipX(Math.random() < 0.5);
    this.heroLayer.add(img);
    this.impacts.push({ img, row, t: 0, dur });
  }
  private tickImpacts(dt: number) {
    for (const p of this.impacts) {
      p.t += dt;
      const k = p.t / p.dur;
      if (k >= 1) {
        p.img.destroy();
        continue;
      }
      p.img.setFrame(p.row * 6 + Math.min(5, Math.floor(k * 6)));
    }
    this.impacts = this.impacts.filter((p) => p.t < p.dur);
  }
  /**
   * The club's scars in the stone (public/art/grave-scars-v1.webp): left where a slam, sweep or quake lands, on
   * the ground under everyone, cooling from ember-lit cracks to weathered marks over about eight seconds.
   */
  private scars: { a: Phaser.GameObjects.Sprite; b: Phaser.GameObjects.Sprite; row: number; t: number }[] = [];
  private scar(row: number, x: number, w: number, flip: boolean) {
    const S = GRAVE_SCARS;
    if (!this.textures.exists(S.key) || !this.graveGround) return;
    const y = this.groundY(x);
    const mk = () => this.add.sprite(x, y, S.key, row * 4).setOrigin(0.5, S.oy[row]).setScale(w / S.w).setFlipX(flip);
    const a = mk(), b = mk().setAlpha(0);
    // on the painted stone, under the shadows and everyone
    const at = this.worldLayer.getIndex(this.graveGround) + 1;
    this.worldLayer.addAt(b, at);
    this.worldLayer.addAt(a, at);
    this.scars.push({ a, b, row, t: 0 });
    while (this.scars.length > 6) {
      const o = this.scars.shift()!;
      o.a.destroy();
      o.b.destroy();
    }
  }
  private tickScars(dt: number, live: boolean) {
    for (const s of this.scars) {
      s.t += dt;
      const t = s.t;
      // the stage it has cooled to (fractional: each step crossfades into the next)
      const st = t < 0.7 ? 0 : t < 1.5 ? (t - 0.7) / 0.8 : t < 2.6 ? 1 : t < 3.4 ? 1 + (t - 2.6) / 0.8 : t < 4.2 ? 2 : t < 5 ? 2 + (t - 4.2) / 0.8 : 3;
      const A = t > 6.5 ? Math.max(0, 1 - (t - 6.5) / 2) : 1;
      const i = Math.min(3, Math.floor(st)), fr = st - i;
      s.a.setFrame(s.row * 4 + i).setAlpha(A);
      if (i < 3 && fr > 0) s.b.setFrame(s.row * 4 + i + 1).setAlpha(A * fr).setVisible(true);
      else s.b.setVisible(false);
    }
    const keep = (s: (typeof this.scars)[number]) => live && s.t < 8.5;
    for (const s of this.scars) if (!keep(s)) { s.a.destroy(); s.b.destroy(); }
    this.scars = this.scars.filter(keep);
  }
  /** the club's strike, watched for (a slam or quake hits the stone whether or not it finds KAGE) */
  private clubWas = { move: "", t: 0 };
  private watchClub(f: typeof this.sim.st.fight) {
    if (!f || f.foe !== "grave") return;
    const n = f.n, mv = n.state === "attack" ? n.move ?? "" : "";
    if (mv === "gslam" || mv === "gquake" || mv === "gsweep") {
      const su = moveTiming(f, n, mv).su;
      if (this.clubWas.move === mv && this.clubWas.t < su && n.t >= su) {
        const reach = mv === "gslam" ? 190 : mv === "gquake" ? 90 : 230;
        const x = n.x + n.face * reach;
        audio.graveClub(mv !== "gsweep");
        // the club meeting the stone, in the hand
        haptic(mv === "gsweep" ? 16 : 38);
        if (mv === "gsweep") {
          this.hitFx(2, x, this.groundY(x) - 18, 0.75, 0.35);
          // the gouge: dragged across the stone towards where the club ends
          this.scar(1, n.x + n.face * 170, 300, n.face < 0);
        } else {
          this.scar(mv === "gslam" ? 0 : 2, x, mv === "gslam" ? 270 : 360, Math.random() < 0.5);
          // the club meets the stone: everything holds for a beat, then the burst and the shake
          this.freeze = Math.max(this.freeze, 0.09);
          this.shake = Math.max(this.shake, 0.28);
          this.hitFx(0, x, this.groundY(x) + 6, mv === "gslam" ? 1.35 : 1.6, 0.62);
        }
      }
    }
    this.clubWas = { move: mv, t: n.t };
  }

  /** the Thousand Eyes, alive over the Gravekeeper's arena */
  private skyEyes: SkyEyes | null = null;
  private skyFlinch = false;
  private skyLastT = 0;
  private updateSkyEyes(f: typeof this.sim.st.fight) {
    const pano = this.env.pano;
    if (!this.graveArena || !pano || !this.textures.exists("sky-eyes")) return;
    if (!this.skyEyes) this.skyEyes = new SkyEyes(this, pano);
    const dt = Math.min(0.1, Math.max(0, this.t - this.skyLastT));
    this.skyLastT = this.t;
    const wv = this.worldCam.worldView, k = f?.k, n = f?.n;
    const kx = k ? (k.x - wv.x) * this.worldCam.zoom : this.scale.width / 2;
    let alarm = false, shut = 0;
    if (f && n) {
      if (n.state === "attack" && n.move && n.move !== "gfire") alarm = n.t < moveTiming(f, n, n.move).su + 0.15;
      shut = f.phase === "won" || n.state === "dead" ? 1 : Math.max(0, Math.min(0.95, 1 - n.hp / Math.max(1, f.nMax)));
    }
    this.skyEyes.update(pano, this.scale.width, dt, { kx, alarm, shut, flinch: this.skyFlinch });
    this.skyFlinch = false;
  }

  /** A fight: guards, thrown kunai, the chain, and the finishing cut. */
  private drawFight() {
    const f = this.sim.st.fight;
    // the Gravekeeper's dead and his effects (in the characters' layer, so they read like them)
    if (f?.foe === "grave" && !this.graveField && GraveField.ready(this)) this.graveField = new GraveField(this, this.heroLayer);
    this.graveField?.update(f?.foe === "grave" ? f : null, f?.n.x ?? 0, (x) => this.groundY(x), this.t, { silhouette: CharacterView.silhouette });
    this.drawShadows(f);
    this.updateSkyEyes(f);
    this.watchClub(f);
    this.tickImpacts(this.freeze > 0 ? 0 : 1 / 60);
    this.tickScars(this.freeze > 0 ? 0 : 1 / 60, f?.foe === "grave");
    if (!f) return;
    const fx = this.fx, gy = (x: number) => this.groundY(x);
    // guards: the blade raised across the body, a pale shimmer on the side the blow comes from
    for (const F of [f.k, f.n]) {
      if (F.state !== "block") continue;
      const x = F.x + F.face * 16, y = gy(F.x) - F.air - (F.low ? 34 : 52);
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 20);
      fx.lineStyle(5, 0x0a0b10, 1).lineBetween(x - F.face * 4, y + 26, x + F.face * 6, y - 26);
      fx.lineStyle(2.4, 0xeef3fa, 1).lineBetween(x - F.face * 4, y + 24, x + F.face * 6, y - 24);
      fx.lineStyle(2, 0x7fe0ff, 0.25 + 0.4 * pulse).strokeEllipse(x + F.face * 8, y, 22, 64);
    }
    // her wind-ups: a glint where the blow will come from (low and sparking for the slide), so every attack
    // can be read before it lands
    const n = f.n;
    if (n.state === "attack" && n.move && n.move !== "ndive" && f.foe !== "sensei") {
      const T = moveTiming(f, n, n.move);
      if (n.t < T.su) {
        const k = n.t / T.su, pulse = 0.6 + 0.4 * Math.sin(this.t * 40);
        const low = n.move === "nslide";
        const x = n.x + n.face * (low ? 30 : 26), y = gy(n.x) - n.air - (low ? 14 : n.move === "nkunai" ? 58 : 56);
        fx.fillStyle(low ? 0xff5a3a : 0xffffff, (0.25 + 0.5 * k) * pulse).fillCircle(x, y, 6 + 10 * k);
        fx.lineStyle(2, low ? 0xffb0a0 : 0xffffff, 0.8 * k).lineBetween(x - 14 * k, y, x + 14 * k, y).lineBetween(x, y - 14 * k, x, y + 14 * k);
        if (low) for (let i = 0; i < 3; i++) fx.fillStyle(0xffd27a, 0.7 * pulse).fillCircle(n.x - n.face * (6 + i * 9), gy(n.x) - 2 - ((this.t * 60 + i * 7) % 8), 1.6);
      }
    }
    // the leap: a pale arc under her while she is up there, and a red mark where she will come down
    if (n.state === "attack" && n.move === "ndive") {
      // (time to the ground under gravity, from her height and fall speed)
      const g = 2300, land = n.x + n.vx * Math.max(0, (Math.sqrt(n.vy * n.vy + 2 * g * n.air) - n.vy) / g);
      fx.fillStyle(0xd8261e, 0.25 + 0.2 * Math.sin(this.t * 30)).fillEllipse(land, gy(land) - 1, 60, 10);
    }
    // his dash: a streak behind him
    if (f.k.state === "dash" && !f.k.flip) {
      const k = f.k, y = gy(k.x) - 40, d = k.dashDir;
      for (let i = 0; i < 4; i++) fx.lineStyle(3 - i * 0.5, 0xffffff, 0.5 - i * 0.1).lineBetween(k.x - d * (20 + i * 6), y - 20 + i * 12, k.x - d * (70 + i * 14), y - 20 + i * 12);
    }
    // her kunai and his chain
    for (const q of f.projs) {
      if (q.kind === "kstar") {
        // a shuriken: a spinning four-point star with a pale blur
        const y = gy(q.x) - q.y, a = this.t * 28 + q.id;
        fx.fillStyle(0xfff6e0, 0.25).fillCircle(q.x, y, 11);
        for (let j = 0; j < 4; j++) {
          const an = a + (j * Math.PI) / 2, c = Math.cos(an), s = Math.sin(an);
          fx.fillStyle(0x1a1d26, 1).fillTriangle(q.x + c * 10, y + s * 10, q.x - s * 3, y + c * 3, q.x + s * 3, y - c * 3);
        }
        fx.fillStyle(0xcfd8e4, 1).fillCircle(q.x, y, 2);
        continue;
      }
      if (q.kind === "kshard") {
        // the obsidian shards in flight: the same glowing blades as over his head, in their attack wedge, pointed
        // along their arc (down on him at the end)
        const y = gy(q.x) - q.y;
        const s = Math.min(1, q.t / 0.5), k = f.k, n = f.n;
        const s2 = Math.min(1, s + 0.06);
        const nx = k.x + (n.x - k.x) * s2, ny = gy(nx) - (k.air + 120 + (1 - (2 * s2 - 1) ** 2) * 260 - s2 * s2 * 60);
        const ax = nx + (nx - q.x) * 6, ay = ny + (ny - y) * 6;
        drawShards(fx, { phase: "fly", t: q.t, x: q.x, y, target: null, tx: ax, ty: ay, volley: 0, hit: false }, k.x, gy(k.x) - k.air, this.t, { x: ax, y: ay });
        continue;
      }
      if (q.kind === "kunai" || q.kind === "kknife") {
        const y = gy(q.x) - q.y, c = Math.sign(q.vx);
        fx.fillStyle(0xfff6e0, 0.35).fillEllipse(q.x - c * 10, y, 40, 12);
        fx.lineStyle(1.2, 0xffffff, 0.5).lineBetween(q.x - c * 18, y, q.x - c * 60, y);
        fx.fillStyle(0x0a0b10, 1).fillTriangle(q.x + c * 12, y, q.x - c * 2, y - 4, q.x - c * 2, y + 4);
        fx.fillStyle(0xeef3fa, 1).fillTriangle(q.x + c * 10, y, q.x, y - 2.4, q.x, y);
        fx.lineStyle(3, 0x0a0b10, 1).lineBetween(q.x - c * 2, y, q.x - c * 11, y);
        fx.lineStyle(1.4, 0xd0302a, 1).strokeCircle(q.x - c * 13, y, 2.2);
      } else if (q.kind === "chain") {
        const k = f.k, dir = q.vx >= 0 ? 1 : -1;
        const sx = k.x + dir * 14, y = gy(k.x) - k.air - 50;
        const tx = q.x;
        const n = Math.max(2, Math.floor(Math.abs(tx - sx) / 8));
        for (let i = 0; i <= n; i++) {
          const x = sx + ((tx - sx) * i) / n;
          fx.fillStyle(0x2a2e36, 1).fillEllipse(x, y, 4.2, 3.2);
          fx.fillStyle(0xcfd8e4, 1).fillCircle(x - 0.6, y - 0.6, 0.9);
        }
        fx.fillStyle(0xfff6e0, 0.35).fillCircle(tx, y, 12);
        fx.fillStyle(0x0a0b10, 1).fillTriangle(tx + dir * 18, y, tx, y - 5, tx, y + 5);
        fx.fillStyle(0xeef3fa, 1).fillTriangle(tx + dir * 16, y, tx + dir * 2, y - 3, tx + dir * 2, y);
        fx.lineStyle(3.2, 0xb02a24, 1).lineBetween(tx, y, tx - dir * 9, y);
      }
    }
    // the finishing cut: a red line through her, held
    if (f.phase === "finisher" && f.pt > 0.3 && f.pt < 1.6) {
      const k = Math.min(1, (f.pt - 0.3) / 0.12), x = f.n.x, y = gy(x) - 50;
      fx.lineStyle(10, 0x0a0b10, 0.9).lineBetween(x - 90 * k, y + 50 * k, x + 90 * k, y - 50 * k);
      fx.lineStyle(5, 0xd8261e, 1).lineBetween(x - 90 * k, y + 50 * k, x + 90 * k, y - 50 * k);
      fx.lineStyle(2, 0xffffff, 0.9).lineBetween(x - 80 * k, y + 44 * k, x + 80 * k, y - 44 * k);
    }
  }

  private puffAt(x: number, y: number, n: number, color: number) {
    for (let i = 0; i < n; i++) this.particles.push({ x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 60, vx: (Math.random() - 0.5) * 120, vy: -Math.random() * 60, life: 0.7, max: 0.7, r: 8 + Math.random() * 10, color, g: 0, kind: "puff" });
  }

  private groundY(x: number) {
    const s = this.sim.surface(x, 20);
    return s ? s.y : this.sim.st.player.y;
  }

  /** Secondary weapons in the samurai's hands (and the shuriken he throws). */
  private drawWeapons() {
    const st = this.sim.st;
    const p = st.player;
    const fx = this.fx;
    const a = p.act;
    const hx = p.x + 8 * st.face, hy = p.y - 52;
    if (a && a.kind === "naginata") {
      const N = WEAPON.naginata;
      const k = Math.max(0, Math.min(1, (a.t - 0.02) / (N.activeTo - 0.02)));
      const ang = -2.3 + 3.3 * (k * k * (3 - 2 * k));
      const L = 150;
      const tx = hx + Math.cos(ang) * L, ty = hy + Math.sin(ang) * L;
      if (a.t >= N.activeFrom && a.t <= N.activeTo + 0.08) {
        // the sweep's arc
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i <= 14; i++) {
          const aa = -2.3 + (ang + 2.3) * (i / 14);
          pts.push({ x: hx + Math.cos(aa) * (L + 6), y: hy + Math.sin(aa) * (L + 6) });
        }
        for (let i = 14; i >= 0; i--) {
          const aa = -2.3 + (ang + 2.3) * (i / 14);
          pts.push({ x: hx + Math.cos(aa) * (L - 34), y: hy + Math.sin(aa) * (L - 34) });
        }
        fx.fillStyle(0xffffff, 0.35).fillPoints(pts, true);
      }
      fx.lineStyle(4, 0x3a2a1e, 1).lineBetween(hx - Math.cos(ang) * 30, hy - Math.sin(ang) * 30, tx, ty);
      const bx = tx + Math.cos(ang) * 30, by = ty + Math.sin(ang) * 30;
      fx.fillStyle(0xdfe5ee, 1).fillTriangle(tx + Math.cos(ang + 1.57) * 4, ty + Math.sin(ang + 1.57) * 4, bx + Math.cos(ang + 1.9) * 6, by + Math.sin(ang + 1.9) * 6, tx - Math.cos(ang + 1.57) * 3, ty - Math.sin(ang + 1.57) * 3);
      fx.fillStyle(0xc9973a, 1).fillCircle(tx, ty, 3);
    } else if (a && a.kind === "odachi") {
      const O = WEAPON.odachi;
      const raise = Math.min(1, a.t / O.activeFrom);
      const k = Math.max(0, Math.min(1, (a.t - O.activeFrom) / (O.activeTo - O.activeFrom)));
      const ang = a.t < O.activeFrom ? -1.4 - 0.7 * raise : -2.1 + 3.0 * (k * k * (3 - 2 * k));
      const L = 140;
      if (a.t < O.activeFrom) {
        // charging: the blade gathers light
        fx.fillStyle(0xffe2a0, 0.25 * raise).fillCircle(hx + Math.cos(ang) * L * 0.7, hy + Math.sin(ang) * L * 0.7, 22 * raise);
      } else if (a.t <= O.activeTo + 0.1) {
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i <= 14; i++) {
          const aa = -2.1 + (ang + 2.1) * (i / 14);
          pts.push({ x: hx + Math.cos(aa) * (L + 8), y: hy + Math.sin(aa) * (L + 8) });
        }
        for (let i = 14; i >= 0; i--) {
          const aa = -2.1 + (ang + 2.1) * (i / 14);
          pts.push({ x: hx + Math.cos(aa) * 30, y: hy + Math.sin(aa) * 30 });
        }
        fx.fillStyle(0xffffff, 0.5).fillPoints(pts, true);
      }
      const tx = hx + Math.cos(ang) * L, ty = hy + Math.sin(ang) * L;
      fx.lineStyle(9, 0x2a2e38, 1).lineBetween(hx, hy, tx, ty);
      fx.lineStyle(5, 0xdfe5ee, 1).lineBetween(hx + Math.cos(ang) * 22, hy + Math.sin(ang) * 22, tx, ty);
      fx.lineStyle(1.6, 0xffffff, 1).lineBetween(hx + Math.cos(ang) * 22, hy + Math.sin(ang) * 22 - 2, tx, ty - 2);
      fx.fillStyle(0xc9973a, 1).fillEllipse(hx + Math.cos(ang) * 20, hy + Math.sin(ang) * 20, 12, 12);
      fx.lineStyle(5, 0x5a0d14, 1).lineBetween(hx - Math.cos(ang) * 10, hy - Math.sin(ang) * 10, hx + Math.cos(ang) * 18, hy + Math.sin(ang) * 18);
    }
    const c = st.wpn.chain;
    if (c && st.wpn.id === "chain-kunai") {
      // the chain kunai: a taut line of links out along its aim, the blade at the end
      const K = WEAPON.chainKunai;
      const dir = c.dir ?? 1, ang = c.ang ?? 0;
      const ux = Math.cos(ang) * dir, uy = Math.sin(ang);
      const sx = p.x + 10 * dir, sy = p.y + K.handY;
      const tipX = p.x + dir * (16 + Math.cos(ang) * c.d), tipY = p.y + K.handY + Math.sin(ang) * c.d;
      const n = Math.max(2, Math.floor(c.d / 8));
      const slack = c.out ? 0 : 6;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const x = sx + (tipX - sx) * u, y = sy + (tipY - sy) * u + Math.sin(u * Math.PI) * slack;
        fx.fillStyle(0x2a2e36, 1).fillEllipse(x, y, 4.2, 3.2);
        fx.fillStyle(0xcfd8e4, 1).fillCircle(x - 0.6, y - 0.6, 0.9);
      }
      const nx = -uy, ny = ux;
      const tip = { x: tipX + ux * 20, y: tipY + uy * 20 };
      fx.fillStyle(0xfff6e0, c.out ? 0.35 : 0.15).fillCircle(tipX + ux * 8, tipY + uy * 8, 14);
      fx.fillStyle(0x0a0b10, 1).fillPoints([tip, { x: tipX + nx * 5, y: tipY + ny * 5 }, { x: tipX - ux * 2, y: tipY - uy * 2 }, { x: tipX - nx * 5, y: tipY - ny * 5 }], true);
      fx.fillStyle(0xeef3fa, 1).fillPoints([{ x: tip.x - ux * 1.5, y: tip.y - uy * 1.5 }, { x: tipX + nx * 3.4, y: tipY + ny * 3.4 }, { x: tipX, y: tipY }], true);
      fx.lineStyle(3.2, 0xb02a24, 1).lineBetween(tipX, tipY, tipX - ux * 9, tipY - uy * 9);
      fx.lineStyle(1.6, 0xcfd8e4, 1).strokeCircle(tipX - ux * 12, tipY - uy * 12, 2.6);
      if (c.out) fx.lineStyle(1.2, 0xffffff, 0.5).lineBetween(tipX - ux * 18, tipY - uy * 18 - 3, tipX - ux * 60, tipY - uy * 60 - 3);
    } else if (c) {
      const K = WEAPON.kusarigama;
      const tipX = p.x + 16 + c.d, tipY = p.y + K.handY - Math.sin(Math.min(1, c.d / K.reach) * Math.PI) * 26;
      const n = Math.max(2, Math.floor(c.d / 9));
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const x = hx + (tipX - hx) * u, y = hy + (tipY - hy) * u + Math.sin(u * Math.PI) * 8;
        fx.fillStyle(0x6a707a, 1).fillCircle(x, y, 1.8);
        fx.fillStyle(0xdfe5ee, 1).fillCircle(x - 0.5, y - 0.5, 0.8);
      }
      // the sickle
      fx.lineStyle(3, 0x3a2a1e, 1).lineBetween(tipX - 10, tipY + 2, tipX, tipY);
      fx.fillStyle(0xdfe5ee, 1).fillPoints([{ x: tipX, y: tipY - 2 }, { x: tipX + 14, y: tipY - 12 }, { x: tipX + 20, y: tipY - 4 }, { x: tipX + 4, y: tipY + 2 }], true);
      fx.lineStyle(1.2, 0xffffff, 1).lineBetween(tipX + 2, tipY - 2, tipX + 16, tipY - 11);
    }
    for (const q of st.projs) {
      if (q.kind !== "pstar" || q.stuck) continue;
      fx.lineStyle(1.2, 0xffffff, 0.45).lineBetween(q.x - 14, q.y - (q.vy / q.vx) * 14, q.x - 50, q.y - (q.vy / q.vx) * 50);
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < 8; i++) {
        const aa = q.rot + (i * Math.PI) / 4;
        const r = i % 2 ? 3 : 10;
        pts.push({ x: q.x + Math.cos(aa) * r, y: q.y + Math.sin(aa) * r });
      }
      fx.fillStyle(0x30343d, 1).fillPoints(pts, true);
      fx.fillStyle(0xeef3fa, 1).fillCircle(q.x, q.y, 2);
    }
  }

  /** a sound effect, lettered into the panel: pops big, settles, holds, gone (all on twos) */
  sfx(x: number, y: number, word: string, fill = "#ffd21e", shadow = "#ff2a8a", size = 1) {
    const q = this.sfxText.find((t) => t.life <= 0) ?? this.sfxText[0];
    q.text.setText(word).setColor(fill).setShadow(4, 4, shadow, 0, true, true).setFontSize(Math.round(40 * size));
    q.life = q.max = 0.55;
    q.x = x;
    q.y = y;
    q.rot = (Math.random() - 0.5) * 0.5;
  }
  private updateSfx(dt: number) {
    for (const q of this.sfxText) {
      if (q.life <= 0) {
        q.text.setAlpha(0);
        continue;
      }
      q.life -= dt;
      const age = q.max - q.life;
      // drawn on twos: three held drawings (big, settle, hold) then it's gone
      const step = Math.floor(age * 12);
      const sc = step === 0 ? 1.45 : step === 1 ? 1.12 : 1;
      const sp = this.toScreen(q.x, q.y);
      q.text.setPosition(sp.x, sp.y - step * 1.5).setRotation(q.rot).setScale(sc * this.dpr * 0.8).setAlpha(q.life > 0.06 ? 1 : 0);
    }
  }

  private popup(x: number, y: number, s: string) {
    const p = this.popups.find((q) => q.life <= 0) ?? this.popups[0];
    p.text.setText(s).setAlpha(1);
    p.life = 0.9;
    p.x = x;
    p.y = y;
  }

  // ───────────────────────────── drawing
  private drawActors(dt: number) {
    const sim = this.sim;
    const st = sim.st;
    const p = st.player;
    const g = this.actors;
    const fx = this.fx;
    g.clear();
    fx.clear();
    this.hotG.clear();
    this.uiG.clear();
    const pal = this.palOf(st.stage);
    // Level 5: the chain kunai on the path until he takes it; the rock the Kunoichi waits on
    const story = this.runOpts.level?.story;
    if (story) for (const r of sim.course.rests) {
      const pk = story[r.i]?.pickup;
      if (!pk) continue;
      const x = (r.x0 + r.x1) / 2 + 12;
      if (x < this.camX - 300 || x > this.camX + this.viewW + 300) continue;
      if (pk === "obsidian-shards") {
        // the obsidian formation fractures as he comes up to it; the blades fly up to circle over his head
        const pl = st.player;
        const broken = (st.picked ?? -1) >= r.i ? 1 : Math.max(0, Math.min(0.999, (pl.x - (x - 190)) / 190));
        drawObsidian(g, x + 40, this.groundY(x + 40), this.t, broken, pl.x, pl.y - 104);
        continue;
      }
      if ((st.picked ?? -1) >= r.i) continue;
      drawPickup(g, x, this.groundY(x), this.t);
    }
    // Level 6: the volcano's air (ash, embers off the lava in the gaps), and the rock formation at the road's end
    this.endG.clear();
    if (pal.key === "volcano" || this.runOpts.level?.outro) {
      const x0 = this.camX - this.viewW * this.playerFrac - 60, x1 = x0 + this.viewW + 120;
      const gaps: { x0: number; x1: number; y: number }[] = [];
      if (pal.key === "volcano") {
        const ps = sim.course.platforms;
        for (let i = 1; i < ps.length; i++) {
          const a = ps[i - 1], b = ps[i];
          if (b.x0 > a.x1 + 2 && b.x0 > x0 && a.x1 < x1) gaps.push({ x0: a.x1, x1: b.x0, y: Math.max(a.y1, b.y0) });
        }
        drawLavaGlow(fx, gaps, this.t);
        // KAGE in the scene: a contact shadow on the rock under his feet, and the lava's red bouncing up
        // onto him (his cloak, his blade), breathing a little with the lava
        const p = sim.st.player;
        const gs = p.alive ? sim.course.support(p.x, 12) : null;
        if (gs) {
          const up = Math.max(0, gs.y - p.y), k = Math.max(0, 1 - up / 220);
          this.endG.fillStyle(0x050404, 0.5 * k).fillEllipse(p.x, gs.y + 2, 74 * (0.6 + 0.4 * k), 12 * (0.6 + 0.4 * k));
          this.endG.fillStyle(0x050404, 0.4 * k).fillEllipse(p.x, gs.y + 1, 40 * (0.6 + 0.4 * k), 6);
        }
        if (!this.bounce && this.textures.exists("glow")) {
          this.bounce = this.add.image(0, 0, "glow").setTint(0xff2a14).setBlendMode(Phaser.BlendModes.ADD);
          this.heroLayer.add(this.bounce);
        }
        if (this.bounce) {
          const pulse = 0.85 + 0.15 * Math.sin(this.t * 2.1) * Math.sin(this.t * 0.7 + 1);
          this.bounce.setVisible(p.alive).setPosition(p.x, (gs ? gs.y : p.y) - 18).setDisplaySize(130, 110).setAlpha(0.3 * pulse);
        }
        const viewH = this.scale.height / this.zoom;
        this.rockFx.update(dt, { x0, x1, y0: this.camY - viewH * 0.75, y1: this.camY + viewH * 0.4 }, gaps);
        this.rockFx.draw(fx);
      }
      const out = this.runOpts.level?.outro;
      const fin = sim.course.finishX;
      // (the Spirit Realm's end is the painting's singularity and the still rocks: no coded rock formation)
      if (out && fin !== undefined && !sim.course.floats.length) {
        const ex = fin + out.endpoint;
        if (pal.key === "volcano" && this.textures.exists("endwall") && out.stopHold !== undefined) {
          // the cave: fixed in the world, its entrance exactly where he stops (st.epi.stop; before the walk
          // begins, where it will be), so he walks into its mouth and stands there
          const stopX = st.epi?.stop ?? fin + 82 * out.walkSec;
          const viewH = this.scale.height / this.zoom;
          // wide enough that its right side always runs off the screen's right edge, never short of it
          let h = Math.max(900, viewH * 0.95);
          h = Math.max(h, ((this.viewW * 0.55 + 40) / (1 - CAVE_MOUTH)) * (1024 / 1213));
          const w = (h * 1213) / 1024;
          const right = stopX + (1 - CAVE_MOUTH) * w;
          if (right - w < x1) {
            if (!this.endWall) {
              this.endWall = this.add.image(0, 0, "endwall").setOrigin(1, 1);
              this.worldLayer.addAt(this.endWall, this.worldLayer.getIndex(this.endG));
            }
            this.endWall.setDisplaySize(w, h).setPosition(right, this.groundY(Math.min(stopX, sim.course.endX - 10)) + 60).setVisible(true);
          } else this.endWall?.setVisible(false);
        } else if (pal.key === "volcano" && this.textures.exists("endwall")) {
          // the volcano wall: it comes in from the right as he walks on, and once its right edge reaches the
          // screen's right edge it stays there, attached, the rest of the way
          const right = Math.max(ex - 400, this.worldCam.worldView.right + 8);
          if (right - 2600 < x1) {
            if (!this.endWall) {
              this.endWall = this.add.image(0, 0, "endwall").setOrigin(1, 1);
              this.worldLayer.addAt(this.endWall, this.worldLayer.getIndex(this.endG));
            }
            const viewH = this.scale.height / this.zoom;
            const h = Math.max(900, viewH * 0.95);
            this.endWall.setDisplaySize((h * 1213) / 1024, h).setPosition(right, this.groundY(Math.min(ex, sim.course.endX - 10)) + 60).setVisible(true);
          } else this.endWall?.setVisible(false);
        } else if (ex - 700 < x1) drawEndMassif(this.endG, ex, this.groundY(Math.min(ex, sim.course.endX - 10)), this.t);
      }
    }
    const kb = st.duel?.boss;
    // her rock: gone once the fight starts (it would stand in the middle of the arena)
    const fa = this.sim.st.fight;
    const perchA = !fa ? 1 : fa.phase === "intro" ? Math.max(0, 1 - fa.pt / 0.8) : 0;
    // her rock: painted once and shown on the backdrop's own layer (so no print over it), lined up with the
    // world every frame
    if (kb?.stand && kb.wx !== undefined && perchA > 0) {
      const style: PerchStyle = pal.key === "snow" ? "snow" : "night";
      const key = ensurePerch(this, style);
      if (!this.perch) {
        this.perch = this.add.image(0, 0, key).setOrigin(PERCH_ORIGIN.x, PERCH_ORIGIN.y).setDepth(30);
        this.bgNearLayer.add(this.perch);
      }
      if (this.perch.texture.key !== key) this.perch.setTexture(key);
      const v = this.worldCam.worldView, z = this.worldCam.zoom;
      this.perch
        .setPosition((kb.wx - v.x) * z, (this.groundY(kb.wx) - v.y) * z)
        .setDisplaySize(PERCH_SIZE.w * z, PERCH_SIZE.h * z)
        .setAlpha(perchA)
        .setVisible(true);
    } else this.perch?.setVisible(false);
    this.drawDuel(dt);
    this.drawFight();

    // enemies: each an illustrated character on the shared rig
    const light = lerpColor(0xffffff, this.env.palette.lightOver, 0.25);
    const cdt = this.freeze > 0 ? 0 : dt * (this.slowmo > 0 ? 0.35 : 1);
    const gAt = (x: number) => this.groundY(x);
    const seen = new Set<number>();
    for (const e of st.enemies) {
      if (e.x < this.camX - 600 || e.x > this.camX + this.viewW + 200) continue;
      if (e.phase === "dead" && e.deadT > 1.6) continue;
      const alpha = e.phase === "dead" ? Math.max(0, 1 - Math.max(0, e.deadT - 0.9) / 0.7) : 1;
      if (e.kind === "colossus" || e.kind === "crawler") {
        // the volcano's rock creatures: their own vector bodies
        if (e.kind === "colossus") {
          if (e.phase === "dead" && e.deadT > 2) continue;
          if (GolemSprite.ready(this)) {
            // the moss-hung golem (the vector colossus only until his art has loaded)
            let gs = this.golemSprites.get(e.id);
            if (!gs) {
              gs = new GolemSprite(this, this.heroLayer);
              this.golemSprites.set(e.id, gs);
            }
            seen.add(e.id);
            gs.giant = e.giant ?? 1;
            gs.update(e, this.t);
          } else drawColossus(g, e, this.t, 1);
          if (e.phase === "windup" && e.atk === "slam") drawSlamWarning(fx, e, Math.min(1, e.t / 0.3), this.t, (x) => this.groundY(x));
        } else drawCrawler(g, e, this.t, 1);
        if (e.phase === "windup") {
          // the alarm mark over its head, its ring closing as the attack nears
          const C = ROCKS.colossus;
          const dur = e.kind === "colossus" ? (e.atk === "throw" ? C.throw.windup : e.atk === "slam" ? C.slam.windup : C.barrage.windup) * e.aggression : e.atk === "pebble" ? ROCKS.crawler.pebble.windup : 0.3;
          const k = Math.min(1, e.t / 0.12), left = Math.max(0, 1 - e.t / dur);
          const ax = e.x - (e.kind === "colossus" ? 10 : 0), ay = e.y - (e.kind === "colossus" ? 200 * (e.giant ?? 1) : e.look ? 215 : 58) - Math.sin(this.t * 10) * 2;
          fx.fillStyle(0x0a0b10, 0.55 * k).fillCircle(ax, ay, 11);
          fx.lineStyle(2.2, pal.enemyAccent, 0.95 * k).beginPath().arc(ax, ay, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left, false).strokePath();
          fx.fillStyle(0xffffff, k).fillRect(ax - 1.6, ay - 7, 3.2, 8.5).fillCircle(ax, ay + 5, 1.8);
        }
        continue;
      }
      const view = this.enemyView(e.id, e.kind === "sword" ? "bandit" : e.kind === "knife" ? "shinobi" : "monk");
      seen.add(e.id);
      const o = enemyFrame(e, this.t);
      view.update({ x: e.x, y: e.y, facing: -1, pose: o.pose, legs: o.legs, grounded: true, dt: cdt, t: this.t, light, rate: o.rate, ones: o.ones, alpha, groundAt: gAt });
      // sword ninjas: the illustrated artwork is what you see (the rig keeps running, hidden)
      let ninja: NinjaSprite | null = null;
      if (e.kind === "archer") {
        // watchtower archers: their own figure (final art when it exists, the placeholder until then)
        view.setVisible(false);
        if (ArcherSprite.ready(this)) {
          let a = this.archerSprites.get(e.id);
          if (!a) {
            a = new ArcherSprite(this, this.heroLayer, this.runOpts.level?.n === 2);
            this.archerSprites.set(e.id, a);
          }
          a.update(e, alpha, this.t);
        } else drawArcher(g, e, this.t, alpha);
      } else if (this.fiery(e.id) && e.kind === "knife" && ThrowerSprite.ready(this)) {
        // the burning village: the fire-thrower
        view.setVisible(false);
        let k = this.throwerSprites.get(e.id);
        if (!k) {
          k = new ThrowerSprite(this, this.heroLayer);
          this.throwerSprites.set(e.id, k);
        }
        k.update(e, alpha, this.t, CharacterView.silhouette);
      } else if (e.kind === "sword" && e.look && GiantFoeSprite.ready(this, e.look)) {
        // the Nightmare: a swordsman drawn as one of the great foes, huge
        view.setVisible(false);
        let k = this.giantFoes.get(e.id);
        if (!k) {
          k = new GiantFoeSprite(this, this.heroLayer, e.look);
          this.giantFoes.set(e.id, k);
        }
        k.update(e, alpha, this.t, CharacterView.silhouette);
      } else if (this.fiery(e.id) && e.kind === "sword" && TorchSprite.ready(this)) {
        // the burning village: the torch-bearer (the mashaal swings through the air: no blade crescent)
        view.setVisible(false);
        let k = this.torchSprites.get(e.id);
        if (!k) {
          k = new TorchSprite(this, this.heroLayer);
          this.torchSprites.set(e.id, k);
        }
        k.update(e, { dt: cdt, alpha, silhouette: CharacterView.silhouette });
      } else if (e.kind === "knife" && KniferSprite.ready(this)) {
        // knife throwers: the kunoichi in red
        view.setVisible(false);
        let k = this.kniferSprites.get(e.id);
        if (!k) {
          k = new KniferSprite(this, this.heroLayer);
          this.kniferSprites.set(e.id, k);
        }
        k.update(e, alpha, this.t, CharacterView.silhouette);
      } else if (e.kind === "sword" && NinjaSprite.ready(this)) {
        ninja = this.ninjaSprites.get(e.id) ?? null;
        if (!ninja) {
          ninja = new NinjaSprite(this, this.heroLayer);
          this.ninjaSprites.set(e.id, ninja);
        }
        ninja.update(e, { dt: cdt, alpha, silhouette: CharacterView.silhouette, facing: -1 });
        view.setVisible(false);
        if (e.phase === "strike" && e.t < 0.16) {
          // the cut reads at gameplay scale: a bright crescent swept down in front of him
          const k = 1 - e.t / 0.16;
          const cx = e.x - 26, cy = e.y - 46, R = 44;
          // from high in front, down through the front, to low (he faces left: the arc sweeps the left side)
          const a0 = -1.9, a1 = -1.9 - 2.0 * Math.min(1, e.t / 0.06);
          fx.lineStyle(9, 0xff3d8b, 0.5 * k).beginPath().arc(cx + 3, cy + 2, R, a0, a1, true).strokePath();
          fx.lineStyle(9, 0x2ee6ff, 0.45 * k).beginPath().arc(cx - 2, cy - 2, R, a0, a1, true).strokePath();
          fx.lineStyle(6, 0xfff6dc, 0.95 * k).beginPath().arc(cx, cy, R, a0, a1, true).strokePath();
        }
      }
      // wind-up warnings: an alarm mark over the head, a glint on the weapon,
      // and for throwers the line the weapon will travel
      if (e.phase === "windup") {
        const k = Math.min(1, e.t / 0.12);
        const pulse = 0.7 + 0.3 * Math.sin(this.t * 28);
        const dur = e.kind === "knife" ? ENEMY.knife.windup * e.aggression : e.kind === "star" ? ENEMY.star.windup * e.aggression : e.kind === "archer" ? archerDraw(e).dur : 0.35;
        const left = Math.max(0, 1 - e.t / dur);
        // "!" above the head, with a ring that closes as the attack nears
        const ax = e.x, ay = e.y - (e.kind === "archer" ? 112 : 104) - Math.sin(this.t * 10) * 2;
        fx.fillStyle(0x0a0b10, 0.55 * k);
        fx.fillCircle(ax, ay, 11);
        fx.lineStyle(2.2, pal.enemyAccent, 0.95 * k);
        fx.beginPath();
        fx.arc(ax, ay, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left, false);
        fx.strokePath();
        fx.fillStyle(0xffffff, k);
        fx.fillRect(ax - 1.6, ay - 7, 3.2, 8.5);
        fx.fillCircle(ax, ay + 5, 1.8);
        const torch = e.kind === "sword" ? this.torchSprites.get(e.id) : undefined;
        const great = e.kind === "sword" ? this.giantFoes.get(e.id) : undefined;
        if (great) {
          const tip = great.tip();
          drawGlint(fx, tip.x, tip.y, 16 * k, 0xffffff, pulse);
        } else if (torch) {
          const tip = torch.flameTip();
          drawGlint(fx, tip.x, tip.y, 14 * k, 0xffd27a, pulse);
        } else if (e.kind === "sword") {
          const tip = ninja ? ninja.bladeTip() : view.blade.tip;
          drawGlint(fx, tip.x, tip.y, 12 * k, 0xffffff, pulse);
        } else if (e.kind !== "archer") {
          const hx = e.x + 8, hy = e.y + (e.kind === "knife" ? ENEMY.knife.handY - 18 : ENEMY.star.handY - 16);
          drawGlint(fx, hx, hy, 13 * k, pal.enemyAccent, pulse);
          drawGlint(fx, hx, hy, 6 * k, 0xffffff, pulse);
        }
        // (archers: the true shot on his level gets the line; their misses and arrows from above don't)
        const trueShot = e.kind === "archer" && e.thrown >= 2 && Math.abs(st.player.y - e.y) < 26;
        if (e.kind === "knife" || trueShot) {
          // the knife's (or arrow's) line: a dashed streak at its exact height, sweeping towards the samurai
          const y = e.y + (e.kind === "archer" ? ENEMY.archer.handY : ENEMY.knife.handY);
          const len = 360 * Math.min(1, e.t / 0.3);
          for (let d = 20; d < len; d += 22) {
            const fade = 1 - d / 380;
            fx.lineStyle(2.2, pal.enemyAccent, 0.75 * k * fade);
            fx.lineBetween(e.x - d, y, e.x - d - 12, y);
          }
          fx.lineStyle(1.2, 0xffffff, 0.6 * k);
          fx.lineBetween(e.x - 20, y, e.x - 20 - len * 0.35, y);
        }
      }
      // shuriken arc preview: a bold dotted path and a pulsing landing ring
      if ((e.kind === "star" || e.kind === "archer") && e.phase === "windup" && e.aim) {
        const a = e.aim;
        const T = e.kind === "archer" ? ENEMY.archer.flight : ENEMY.star.flight;
        const gr = e.kind === "archer" ? ENEMY.archer.gravity : ENEMY.star.gravity;
        const fadeIn = Math.min(1, e.t / 0.18);
        for (let i = 1; i <= 26; i++) {
          const tt = (i / 26) * T;
          const x = a.x0 + a.vx * tt, y = a.y0 + a.vy * tt + 0.5 * gr * tt * tt;
          fx.fillStyle(0x0a0b10, 0.35 * fadeIn);
          fx.fillCircle(x, y + 1, 3.2);
          fx.fillStyle(i % 2 ? 0xffffff : pal.enemyAccent, 0.9 * fadeIn);
          fx.fillCircle(x, y, 2.4);
        }
        const lx = a.x0 + a.vx * T, ly = a.y0 + a.vy * T + 0.5 * gr * T * T;
        const ring = 10 + 4 * Math.sin(this.t * 14);
        fx.lineStyle(2.6, pal.enemyAccent, 0.95 * fadeIn);
        fx.strokeEllipse(lx, ly, ring * 2.4, ring * 0.9);
        fx.lineStyle(2.8, 0xffffff, 0.95 * fadeIn);
        fx.lineBetween(lx - 7, ly - 10, lx + 7, ly - 2);
        fx.lineBetween(lx - 7, ly - 2, lx + 7, ly - 10);
      }
    }

    for (const [id, v] of this.enemyViews) if (!seen.has(id)) {
      v.destroy();
      this.enemyViews.delete(id);
    }
    for (const [id, n] of this.ninjaSprites) if (!seen.has(id)) {
      n.destroy();
      this.ninjaSprites.delete(id);
    }
    for (const [id, n] of this.archerSprites) if (!seen.has(id)) {
      n.destroy();
      this.archerSprites.delete(id);
    }
    for (const [id, n] of this.giantFoes) if (!seen.has(id)) {
      n.destroy();
      this.giantFoes.delete(id);
    }
    for (const [id, n] of this.torchSprites) if (!seen.has(id)) {
      n.destroy();
      this.torchSprites.delete(id);
    }
    for (const [id, n] of this.throwerSprites) if (!seen.has(id)) {
      n.destroy();
      this.throwerSprites.delete(id);
    }
    for (const [id, n] of this.kniferSprites) if (!seen.has(id)) {
      n.destroy();
      this.kniferSprites.delete(id);
    }
    for (const [id, n] of this.golemSprites) if (!seen.has(id)) {
      n.destroy();
      this.golemSprites.delete(id);
    }

    // the obsidian shards: circling over his head, or out on a volley
    // (in the fight, while the shards are out on him, they are not over his head)
    if (st.shards && st.player.alive && !st.fight?.projs.some((q) => q.kind === "kshard")) {
      const sh = st.shards;
      const te = sh.target !== null ? st.enemies.find((z) => z.id === sh.target) : undefined;
      const aim = te ? { x: te.x, y: te.y - (te.air ?? 0) - (te.kind === "colossus" ? 94 : te.kind === "crawler" ? 16 : 40) } : null;
      // the ring over his head as he is drawn now (taller in the Nightmare and in the last fight)
      drawShards(this.hotG, sh, st.player.x, st.player.y, this.t, aim, -(76 * FIG * (this.nightmare ? 1.18 : 1) + 44));
    }
    // projectiles
    let arrowsUsed = 0;
    for (const im of this.arrowImgs) im.setVisible(false);
    for (const k of this.kunaiImgs) k.img.setVisible(false);
    for (const k of this.fireballImgs) k.img.setVisible(false);
    let kunaiUsed = 0, fireUsed = 0;
    for (const q of st.projs) {
      if (q.kind === "boulder" || q.kind === "pebble" || q.kind === "rock") {
        if (q.t >= 0) drawRockProj(this.hotG, q, this.t);
        continue;
      }
      if (q.kind === "wave") {
        if (q.t >= 0) drawWave(g, q, this.t, (x) => this.groundY(x));
        continue;
      }
      if (q.kind === "pknife") {
        if (q.stuck) continue;
        fx.lineStyle(1.4, 0xffffff, 0.55);
        fx.lineBetween(q.x - 20, q.y - 2, q.x - 70, q.y - 2);
        fx.lineBetween(q.x - 24, q.y + 2, q.x - 54, q.y + 2);
        fx.fillStyle(0x3b414d, 1);
        fx.fillPoints([{ x: q.x + 16, y: q.y }, { x: q.x - 2, y: q.y - 3.6 }, { x: q.x - 4, y: q.y + 3.6 }], true);
        fx.fillStyle(0xeef3fa, 1);
        fx.fillPoints([{ x: q.x + 15, y: q.y }, { x: q.x - 2, y: q.y - 3 }, { x: q.x - 2, y: q.y - 0.8 }], true);
        fx.fillStyle(0x0a0b10, 1);
        fx.fillRect(q.x - 14, q.y - 2.2, 12, 4.4);
        continue;
      }
      if (q.kind === "arrow" && this.textures.exists(ARROW_ART.key)) {
        // the archer's flaming arrow (the art points left, tip at its left end)
        const ang = Math.atan2(q.vy, q.vx);
        let im = this.arrowImgs[arrowsUsed];
        if (!im) {
          im = this.add.image(0, 0, ARROW_ART.key).setOrigin(0.03, 0.5).setScale(ARROW_ART.len / ARROW_ART.w);
          this.worldLayer.add(im);
          this.arrowImgs.push(im);
        }
        arrowsUsed++;
        const c = Math.cos(ang), sn = Math.sin(ang);
        // stuck in the ground: buried a little, the flame dying
        const hx = q.stuck ? q.x + c * 6 : q.x, hy = q.stuck ? q.y + sn * 6 : q.y;
        // stuck and burning: a flickering glow at its foot (a hazard); burnt out: a dark charred shaft
        const burning = q.stuck && (q.burn ?? 0) > 0;
        im.setVisible(true).setPosition(hx, hy).setRotation(ang + Math.PI).setAlpha(!q.stuck || burning ? 1 : 0.55);
        if (q.stuck) im.setTint(burning ? 0xffffff : 0x2a2420);
        else im.clearTint();
        if (!q.stuck) fx.fillStyle(0xff7a2a, 0.22).fillEllipse(hx - c * 10, hy - sn * 10, 40, 18);
        else if (burning) {
          const fl = 0.75 + 0.25 * Math.sin(this.t * 31 + q.id);
          const fade = Math.min(1, (q.burn ?? 0) / 0.6);
          fx.fillStyle(0xff5a1a, 0.35 * fl * fade).fillEllipse(q.x, q.y - 4, 34, 14);
          fx.fillStyle(0xffd27a, 0.5 * fl * fade).fillEllipse(q.x, q.y - 2, 12, 6);
        }
        continue;
      }
      if (q.kind === "arrow") {
        // an arrow along its flight (or standing in the snow where it struck), with a pale backlight
        const ang = Math.atan2(q.vy, q.vx);
        const c = Math.cos(ang), sn = Math.sin(ang);
        const hx = q.stuck ? q.x + c * 6 : q.x, hy = q.stuck ? q.y + sn * 6 : q.y;
        if (!q.stuck) {
          fx.fillStyle(0xfff6e0, 0.3).fillEllipse(hx - c * 16, hy - sn * 16, 46, 16);
          fx.lineStyle(1.2, 0xffffff, 0.4).lineBetween(hx - c * 44, hy - sn * 44, hx - c * 90, hy - sn * 90);
        }
        fx.lineStyle(3.4, 0x0a0b10, 1).lineBetween(hx, hy, hx - c * 40, hy - sn * 40);
        fx.lineStyle(1.8, 0x8a6236, 1).lineBetween(hx, hy, hx - c * 40, hy - sn * 40);
        fx.fillStyle(0x0a0b10, 1).fillTriangle(hx + c * 9, hy + sn * 9, hx - sn * 4, hy + c * 4, hx + sn * 4, hy - c * 4);
        fx.fillStyle(0xeef3fa, 1).fillTriangle(hx + c * 7.5, hy + sn * 7.5, hx - sn * 2.6, hy + c * 2.6, hx, hy);
        const fxx = hx - c * 36, fyy = hy - sn * 36;
        fx.fillStyle(0xf2ece0, 1).fillTriangle(fxx, fyy, fxx - c * 9 - sn * 5, fyy - sn * 9 + c * 5, fxx - c * 3, fyy - sn * 3);
        fx.fillStyle(0xc8302a, 1).fillTriangle(fxx, fyy, fxx - c * 9 + sn * 5, fyy - sn * 9 - c * 5, fxx - c * 3, fyy - sn * 3);
        continue;
      }
      if (q.kind === "knife" && (this.burning || (q.from !== undefined && this.fiery(q.from))) && FireballSprite.ready(this)) {
        // the fire-thrower's fire ball: its glow on the air around it
        let k = this.fireballImgs[fireUsed];
        if (!k) {
          k = new FireballSprite(this, this.worldLayer);
          this.fireballImgs.push(k);
        }
        fireUsed++;
        fx.fillStyle(0xff8a2a, 0.16).fillCircle(q.x - 8, q.y, 26);
        k.update(q.x, q.y, this.t, fireUsed);
        continue;
      }
      if (q.kind === "knife" && KunaiSprite.ready(this)) {
        // her kunai, the red tassel streaming behind it (a faint speed line so it reads against any sky)
        let k = this.kunaiImgs[kunaiUsed];
        if (!k) {
          k = new KunaiSprite(this, this.worldLayer);
          this.kunaiImgs.push(k);
        }
        kunaiUsed++;
        fx.lineStyle(1.2, 0xffffff, 0.4).lineBetween(q.x + 40, q.y - 1, q.x + 80, q.y - 1);
        k.update(q.x, q.y, this.t, kunaiUsed);
        continue;
      }
      if (q.kind === "knife") {
        fx.lineStyle(1.2, 0xffffff, 0.45);
        fx.lineBetween(q.x + 18, q.y - 2, q.x + 60, q.y - 2);
        fx.lineBetween(q.x + 22, q.y + 2, q.x + 48, q.y + 2);
        fx.fillStyle(0xfff6e0, 0.35);
        fx.fillEllipse(q.x, q.y, 54, 20);
        fx.fillStyle(0x0a0b10, 0.9);
        fx.fillPoints([{ x: q.x - 19, y: q.y }, { x: q.x + 3, y: q.y - 5 }, { x: q.x + 5, y: q.y + 5 }], true);
        fx.fillStyle(0x3b414d, 1);
        fx.fillPoints([{ x: q.x - 17, y: q.y }, { x: q.x + 2, y: q.y - 3.8 }, { x: q.x + 4, y: q.y + 3.8 }], true);
        fx.fillStyle(0xeef3fa, 1);
        fx.fillPoints([{ x: q.x - 16, y: q.y }, { x: q.x + 2, y: q.y - 3.1 }, { x: q.x + 2, y: q.y - 0.8 }], true);
        fx.fillStyle(0x0a0b10, 1);
        fx.fillRect(q.x + 3, q.y - 2, 10, 4);
        fx.fillStyle(pal.enemyAccent, 1);
        fx.fillRect(q.x + 12, q.y - 1.2, 5, 2.4);
      } else {
        const rot = q.stuck ? 0.6 : q.rot;
        const cy = q.stuck ? q.y - 6 : q.y;
        // pale backlight so steel reads against any world
        fx.fillStyle(0xfff6e0, 0.35);
        fx.fillCircle(q.x, cy, 20);
        fx.lineStyle(2, pal.enemyAccent, 0.8);
        fx.strokeCircle(q.x, cy, 16);
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i < 8; i++) {
          const a = rot + (i * Math.PI) / 4;
          const r = i % 2 ? 4 : 12.5;
          pts.push({ x: q.x + Math.cos(a) * r, y: cy + Math.sin(a) * r });
        }
        if (!q.stuck) {
          fx.lineStyle(1, 0xffffff, 0.35);
          fx.strokeCircle(q.x, cy, 12);
        }
        fx.fillStyle(0x30343d, 1);
        fx.fillPoints(pts, true);
        fx.fillStyle(0xdfe5ee, 1);
        fx.fillCircle(q.x, cy, 2.2);
      }
    }

    // the ghost army
    this.hordeView?.update(sim, dt, this.t);
    this.senseiView?.update(sim.st.fight, (x) => this.groundY(x), this.paused ? 0 : dt, this.worldCam.worldView.top);
    // hero
    const running = this.running;
    if (p.slashT < 0) this.anim.swordOut = Math.max(0, this.anim.swordOut - dt);
    // spent after the last duel; lost in thought (head down a little, slower) through a quiet stretch
    const ho = heroFrame(p, { guard: this.anim.swordOut }, this.t, running, st.epi ? 1 : st.rest >= 0 ? 0.35 : 0);
    const boost = st.boost;
    if (p.alive && boost > 0.05) {
      ho.pose.lean += 0.16 * boost;
      ho.pose.head -= 0.08 * boost;
      // speed lines
      if (Math.random() < boost * 0.9) {
        const y = p.y - 8 - Math.random() * 90;
        this.particles.push({ x: p.x + 120 + Math.random() * 260, y, vx: -st.speed * 1.6, vy: 0, life: 0.25, max: 0.25, r: 30 + Math.random() * 50, color: 0xffffff, g: 0, kind: "streak" });
      }
    }
    if (this.senseiX !== null) {
      if (this.textures.exists("sensei-mountain")) {
        if (!this.senseiImg) {
          // his mountain's foot rests on the road just past where KAGE stops; he looks down at him
          this.senseiImg = this.add.image(0, 0, "sensei-mountain").setOrigin(0, 1);
          this.senseiImg.setScale(SENSEI_H / this.senseiImg.height);
          this.worldLayer.add(this.senseiImg);
        }
        // his mountain's right edge meets the right edge of the screen at the spot where KAGE stops
        // (the camera keeps a fixed lead on him, so the screen's right edge there is predictable)
        const stop = this.senseiX - 120;
        const lead = this.worldCam.worldView.right - this.sim.st.player.x;
        const x = stop + lead - this.senseiImg.displayWidth + 4;
        this.senseiImg.setPosition(x, this.groundY(x) + 8);
      } else this.drawSensei(this.actors, dt);
    }
    const hv = this.heroView!;
    hv.setVisible(p.alive || p.deadT < 3);
    this.heroSprite?.setVisible(p.alive || p.deadT < 3);
    if (p.alive || p.deadT < 3) {
      const flick = st.pinv > 0 && Math.floor(this.t * 20) % 2 === 0 ? 0.35 : 1;
      hv.update({ x: p.x, y: p.y, facing: st.face, pose: ho.pose, legs: ho.legs, grounded: ho.grounded, dt: cdt, t: this.t, light: 0xffffff, rate: ho.rate, ones: ho.ones, alpha: flick, groundAt: gAt });
      // the illustrated KAGE is what you see; the rig keeps running underneath for blade and hand positions
      const hs = this.heroSprite;
      if (hs) {
        hv.setVisible(false);
        hs.setVisible(!this.senseiView?.heroHidden);
        // his secondary weapon's drawings, for as long as its use lasts (a cut of the katana takes over)
        const au = this.armsUse, aseq = au ? KAGE_ARMS.seq[au.kind] : null;
        if (au && (!aseq || this.t - au.t0 > aseq.dur || p.slashT >= 0 || !p.alive)) this.armsUse = null;
        hs.update({
          arms: this.armsUse && aseq ? { kind: this.armsUse.kind, k: (this.t - this.armsUse.t0) / aseq.dur } : null,
          x: p.x, y: p.y, facing: st.face, grounded: p.grounded, alive: p.alive, deadT: p.deadT, vy: p.vy, speed: st.speed,
          dodge: sim.standing && !st.fight && st.t - st.lastDodge < 0.36 ? (st.t - st.lastDodge) / 0.36 : -1,
          fight: st.fight ? { ...st.fight.k, dur: st.fight.k.span }
            // the ghost army: he reels from a blow (unless already cutting again), then is back in his stance
            : st.horde && st.horde.hurt >= 0 && st.horde.hurt < HORDE.hurt && p.slashT < 0 && p.alive ? { state: "hit", move: null, t: st.horde.hurt, back: false, low: false, walked: 0, vy: 0, dur: HORDE.hurt }
            : undefined,
          slash: p.slashT >= 0 ? p.slashT / (SLASH.activeTo + 0.05) : -1, alpha: flick, guard: !!st.horde, tint: st.horde ? 0xff8080 : this.runOpts.level?.n === 1 ? 0x96abe2 : undefined, silhouette: CharacterView.silhouette, dt: cdt, // (Level 1: the night's blue on him)
        });
        // (Level 10: everyone in this fight is drawn 15% larger)
        if (this.senseiView) hs.img.setScale(hs.img.scaleX * 1.15, hs.img.scaleY * 1.15);
        // (the Nightmare: Kage and every opponent drawn 18% larger, standing where they stood)
        if (this.nightmare) {
          this.nmGrow(hs.img);
          for (const m of [this.ninjaSprites, this.kniferSprites, this.archerSprites, this.torchSprites, this.throwerSprites, this.golemSprites] as Map<number, { img: Phaser.GameObjects.Sprite }>[])
            for (const v of m.values()) {
              this.nmGrow(v.img, 1.18 * ((v as { giant?: number }).giant ?? 1));
              // (the archers and the colossus have no silhouette of their own: filled black here)
              if (m === (this.archerSprites as unknown) || m === (this.golemSprites as unknown)) v.img.setTintFill(SIL.c);
            }
        }
      }
      if (p.slashT >= 0 && p.slashT <= SLASH.activeTo + 0.05) this.trail.push({ base: { ...hv.blade.base }, tip: { ...hv.blade.tip }, t: this.t });
      this.drawWeapons();
    }
    if (this.bossView?.footfall) {
      const ff = this.bossView.footfall;
      this.bossView.footfall = null;
      this.puff(ff.x, ff.y, 3, this.env.palette);
      this.shake = Math.max(this.shake, 0.03);
    }
    this.trail = this.trail.filter((s) => this.t - s.t < 0.12);
    // multiples: during a fast cut the arm and blade are drawn several times at once along the swing
    if (this.trail.length >= 4 && p.alive) {
      const sh = { x: p.x + 2, y: p.y - 50 };
      const picks = [Math.floor(this.trail.length * 0.25), Math.floor(this.trail.length * 0.55)];
      picks.forEach((ix, n) => {
        const s0 = this.trail[ix];
        const al = 0.5 + 0.2 * n;
        const ux = s0.tip.x - s0.base.x, uy = s0.tip.y - s0.base.y, L = Math.hypot(ux, uy) || 1;
        const nx = -uy / L, ny = ux / L;
        const blade = [{ x: s0.base.x + nx * 1.6, y: s0.base.y + ny * 1.6 }, { x: s0.tip.x, y: s0.tip.y }, { x: s0.base.x - nx * 1.6, y: s0.base.y - ny * 1.6 }];
        fx.lineStyle(4.5, 0x0a0b10, al).lineBetween(sh.x, sh.y, s0.base.x, s0.base.y);
        const sil = CharacterView.silhouette;
        fx.lineStyle(2.6, sil ? CharacterView.SIL : 0xffd21e, al).lineBetween(sh.x, sh.y, s0.base.x, s0.base.y);
        fx.fillStyle(sil ? CharacterView.SIL : 0xf6a878, al).fillCircle(s0.base.x, s0.base.y, 2.6);
        fx.lineStyle(1.6, 0x0a0b10, al).strokePoints(blade, true);
        fx.fillStyle(0xeef3fa, al).fillPoints(blade, true);
      });
    }
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i];
      const k = 1 - (this.t - b.t) / 0.12;
      const mid = (u: { x: number; y: number }, v: { x: number; y: number }, f: number) => ({ x: u.x + (v.x - u.x) * f, y: u.y + (v.y - u.y) * f });
      const quad = [mid(a.base, a.tip, 0.4), a.tip, b.tip, mid(b.base, b.tip, 0.4)];
      // a drawn smear: misregistered magenta and cyan plates behind a cream blade-shape, edged in ink
      fx.fillStyle(0xff3d8b, 0.55 * k).fillPoints(quad.map((q) => ({ x: q.x + 3, y: q.y + 2 })), true);
      fx.fillStyle(0x2ee6ff, 0.45 * k).fillPoints(quad.map((q) => ({ x: q.x - 2, y: q.y - 2 })), true);
      fx.fillStyle(0xfff6dc, 0.95 * k).fillPoints(quad, true);
      fx.lineStyle(2.4 * k + 0.6, 0x0a0b10, Math.min(1, k * 1.4));
      fx.lineBetween(a.tip.x, a.tip.y, b.tip.x, b.tip.y);
    }

    // particles
    const pdt = dt * (this.slowmo > 0 ? 0.35 : 1);
    this.particles = this.particles.filter((q) => (q.life -= pdt) > 0);
    this.fxClock += dt;
    const fxStep = this.fxClock >= 1 / 12;
    if (fxStep) this.fxClock = 0;
    for (const q of this.particles) {
      q.vy += q.g * pdt;
      q.x += q.vx * pdt;
      q.y += q.vy * pdt;
      // effects are drawings held for two frames, then the next drawing replaces them
      if (fxStep || q.hx === undefined) {
        q.hx = q.x; q.hy = q.y; q.hk = q.life / q.max; q.hvx = q.vx; q.hvy = q.vy;
      }
      const k = q.hk!;
      const qx = q.hx!, qy = q.hy!;
      if (q.kind === "burst") {
        // a jagged comic impact star: misregistered plates under a yellow star, edged in ink
        const grow = 1 - k;
        const R = q.r * (0.55 + 0.6 * Math.min(1, grow * 3));
        const pts = (r: number, ox: number, oy: number) => {
          const o: { x: number; y: number }[] = [];
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2 + (q.a ?? 0);
            const rr = i % 2 ? r * 0.48 : r * (0.9 + 0.2 * Math.sin(i * 7.3));
            o.push({ x: qx + ox + Math.cos(a) * rr, y: qy + oy + Math.sin(a) * rr });
          }
          return o;
        };
        const al = Math.min(1, k * 2.2);
        fx.fillStyle(0xff2a8a, 0.8 * al).fillPoints(pts(R * 1.06, 3, 2), true);
        fx.fillStyle(0x2ae6ff, 0.7 * al).fillPoints(pts(R * 1.02, -2, -2), true);
        fx.fillStyle(q.color, al).fillPoints(pts(R, 0, 0), true);
        fx.lineStyle(2.4, 0x0a0b10, al).strokePoints(pts(R, 0, 0), true);
        fx.fillStyle(0xffffff, al).fillPoints(pts(R * 0.42, 0, 0), true);
        continue;
      }
      if (q.kind === "cut") {
        const len = 110 * (1 - k * 0.4);
        const w = 4 * k;
        const ca = Math.cos(q.a!), sa = Math.sin(q.a!);
        fx.fillStyle(q.color, Math.min(1, k * 1.6));
        fx.fillPoints([{ x: qx - ca * len / 2, y: qy - sa * len / 2 }, { x: qx - sa * w, y: qy + ca * w }, { x: qx + ca * len / 2, y: qy + sa * len / 2 }, { x: qx + sa * w, y: qy - ca * w }], true);
      } else if (q.kind === "streak") {
        fx.lineStyle(3, 0x0a0b10, 0.55 * k);
        fx.lineBetween(qx, qy, qx + q.r, qy);
        fx.lineStyle(1.4, q.color, 0.85 * k);
        fx.lineBetween(qx + 2, qy, qx + q.r - 2, qy);
      } else if (q.kind === "puff") {
        // a flat, inked dust cloud: three lobes, shrinking in steps
        const R = q.r * (1.6 - k * 0.6);
        const al = Math.min(1, k * 1.8);
        fx.lineStyle(2, 0x0a0b10, 0.9 * al);
        fx.fillStyle(q.color, 0.95 * al);
        for (const [ox, oy, rr] of [[-0.55, 0.15, 0.62], [0.5, 0.2, 0.55], [0, -0.25, 0.75]] as const) {
          fx.fillCircle(qx + ox * R, qy + oy * R, rr * R);
          fx.strokeCircle(qx + ox * R, qy + oy * R, rr * R);
        }
        fx.fillStyle(q.color, 0.95 * al);
        for (const [ox, oy, rr] of [[-0.55, 0.15, 0.62], [0.5, 0.2, 0.55], [0, -0.25, 0.75]] as const) fx.fillCircle(qx + ox * R, qy + oy * R, rr * R - 1.5);
      } else {
        // a flat shard along its flight, inked
        const sp = Math.hypot(q.hvx!, q.hvy!) || 1;
        const ux = q.hvx! / sp, uy = q.hvy! / sp;
        const L = q.r * (2.2 + Math.min(3, sp / 160)), W = q.r * 0.7;
        const pts = [{ x: qx + ux * L, y: qy + uy * L }, { x: qx - uy * W, y: qy + ux * W }, { x: qx - ux * L * 0.6, y: qy - uy * L * 0.6 }, { x: qx + uy * W, y: qy - ux * W }];
        const al = Math.min(1, k * 2);
        if (q.color !== 0x0a0b10) fx.lineStyle(1.6, 0x0a0b10, al).strokePoints(pts, true);
        fx.fillStyle(q.color, al).fillPoints(pts, true);
      }
    }

    this.updateSfx(dt);
    for (const pp of this.popups) {
      if (pp.life <= 0) continue;
      pp.life -= dt;
      pp.y -= dt * 40;
      const sp = this.toScreen(pp.x, pp.y);
      pp.text.setPosition(sp.x, sp.y).setAlpha(Math.min(1, pp.life * 3)).setScale(this.dpr * 1.05);
    }
  }

  /** Current stage name (for the HUD). */
  stageInfo() {
    const s = stageAt(this.sim.st.stage);
    return { name: s.name, kanji: s.kanji, loop: s.loop, index: s.index };
  }

  /** Visible platforms for debugging. */
  visiblePlatforms(): Platform[] {
    return this.sim.course.platforms.filter((p) => p.x1 > this.camX - 300 && p.x0 < this.camX + this.viewW);
  }
}

