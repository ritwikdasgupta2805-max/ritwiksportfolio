/**
 * Hand-designed terrain segments. Each one describes a short, readable idea
 * (a ditch, a ledge, a duel, a broken bridge…) with a little randomness inside
 * designed ranges. The generator stitches them into chunks and the solver
 * rejects any instance that could not be survived with human timing.
 */
import type { EnemyKind, ObstacleKind, PlatKind } from "./course";
import type { Rng } from "./rng";
import { PHYS } from "./config";

export interface PiecePlat {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  kind: PlatKind;
}
export interface PieceObstacle {
  x: number;
  kind: ObstacleKind;
}
export interface PieceEnemy {
  x: number;
  kind: EnemyKind;
}

/** Relative layout produced by a segment, starting at x = 0 and the current ground height. */
export interface Layout {
  plats: PiecePlat[];
  obstacles: PieceObstacle[];
  enemies: PieceEnemy[];
  endX: number;
  endY: number;
}

export class Builder {
  x = 0;
  y: number;
  plats: PiecePlat[] = [];
  obstacles: PieceObstacle[] = [];
  enemies: PieceEnemy[] = [];
  /** horizontal length of a full jump on level ground at this chunk's speed */
  J: number;
  constructor(public rng: Rng, y: number, public speed = 300) {
    this.y = y;
    this.J = ((2 * PHYS.jumpV) / PHYS.gravity) * speed;
  }
  r(a: number, b: number) {
    return Math.round(this.rng.range(a, b));
  }
  /** Level ground (merges with the previous piece when nothing changes). */
  flat(len: number, kind: PlatKind = "ground") {
    const last = this.plats[this.plats.length - 1];
    if (last && last.x1 === this.x && last.kind === kind && last.y0 === this.y && last.y1 === this.y) last.x1 += len;
    else this.plats.push({ x0: this.x, x1: this.x + len, y0: this.y, y1: this.y, kind });
    this.x += len;
    return this;
  }
  /** Slope; negative dy climbs. */
  ramp(len: number, dy: number, kind: PlatKind = "ground") {
    this.plats.push({ x0: this.x, x1: this.x + len, y0: this.y, y1: this.y + dy, kind });
    this.x += len;
    this.y += dy;
    return this;
  }
  /** A gap; the next piece begins `dy` higher (negative) or lower (positive). */
  gap(w: number, dy = 0) {
    this.x += w;
    this.y += dy;
    return this;
  }
  /** A cliff step with no gap: the next piece starts at a different height. */
  step(dy: number) {
    this.y += dy;
    return this;
  }
  bridge(len: number) {
    return this.flat(len, "bridge");
  }
  rock(x: number, kind: ObstacleKind = "rock") {
    this.obstacles.push({ x, kind });
    return this;
  }
  enemy(kind: EnemyKind, x: number) {
    this.enemies.push({ kind, x });
    return this;
  }
  layout(): Layout {
    return { plats: this.plats, obstacles: this.obstacles, enemies: this.enemies, endX: this.x, endY: this.y };
  }
}

export interface Segment {
  id: string;
  /** stages (0-4) this design belongs to; from the second loop on, every segment is eligible */
  stages: number[];
  /** 1 (gentle) … 5 (demanding) */
  difficulty: number;
  /** tends to raise (-1) or lower (+1) the ground; used to keep the course within view */
  drift?: -1 | 0 | 1;
  build: (b: Builder) => void;
}

const S = (id: string, stages: number[], difficulty: number, build: (b: Builder) => void, drift: -1 | 0 | 1 = 0): Segment => ({
  id, stages, difficulty, build, drift,
});

export const SEGMENTS: Segment[] = [
  // ── Countryside: open road, first duels, first jumps
  S("road-duel", [0, 1, 3], 1, (b) => {
    b.flat(b.r(560, 660));
    b.enemy("sword", b.x - b.r(120, 200));
  }),
  S("field-rocks", [0, 1], 1, (b) => {
    b.flat(b.r(220, 280));
    b.rock(b.x, b.rng.pick(["rock", "stump"]));
    b.flat(b.r(260, 320));
    b.rock(b.x, "rock");
    b.flat(220);
  }),
  S("gentle-hill", [0, 2], 1, (b) => {
    const h = b.r(40, 70);
    b.flat(80).ramp(b.r(220, 260), -h).flat(b.r(140, 200)).ramp(b.r(220, 260), h).flat(120);
  }),
  S("terrace-up", [0, 1, 4], 2, (b) => {
    b.flat(b.r(200, 240)).step(-b.r(40, 60)).flat(b.r(360, 420));
    b.enemy("sword", b.x - b.r(80, 140));
  }, -1),
  S("terrace-down", [0, 1, 3], 1, (b) => {
    b.flat(b.r(180, 230)).step(b.r(60, 90)).flat(b.r(300, 360));
  }, 1),
  S("ditch", [0, 1, 2], 2, (b) => {
    b.flat(b.r(160, 200)).gap(b.r(70, 95)).flat(b.r(320, 380));
  }),
  S("two-duels", [0, 3, 4], 2, (b) => {
    b.flat(b.r(820, 900));
    b.enemy("sword", 330 + b.r(0, 40));
    b.enemy("sword", b.x - b.r(80, 120));
  }),
  S("rock-then-duel", [0, 1], 2, (b) => {
    b.flat(b.r(240, 280));
    b.rock(b.x, "stump");
    b.flat(b.r(420, 480));
    b.enemy("sword", b.x - b.r(60, 110));
  }),

  // ── Bamboo forest: knife throwers, small gaps, denser enemies
  S("knife-glade", [1, 3], 2, (b) => {
    b.flat(b.r(700, 780));
    b.enemy("knife", b.x - b.r(60, 120));
  }),
  S("ditch-knife", [1, 2], 3, (b) => {
    b.flat(b.r(200, 240)).gap(b.r(85, 110)).flat(b.r(620, 680));
    b.enemy("knife", b.x - b.r(60, 100));
  }),
  S("double-ditch", [1, 2], 2, (b) => {
    b.flat(b.r(160, 200)).gap(b.r(90, 115)).flat(b.r(230, 270)).gap(b.r(90, 120)).flat(b.r(300, 340));
  }),
  S("duel-then-knife", [1, 3, 4], 3, (b) => {
    b.flat(b.r(1020, 1100));
    b.enemy("sword", 360 + b.r(0, 40));
    b.enemy("knife", b.x - b.r(60, 100));
  }),
  S("stream-bridge", [1, 3], 1, (b) => {
    b.flat(b.r(120, 160)).bridge(b.r(320, 400)).flat(b.r(220, 280));
  }),
  S("knife-pair", [1, 4], 3, (b) => {
    b.flat(b.r(1060, 1140));
    b.enemy("knife", 520 + b.r(0, 40));
    b.enemy("knife", b.x - b.r(60, 100));
  }),

  // ── Mountain pass: cliffs, ledges, shuriken
  S("cliff", [2, 4], 3, (b) => {
    b.flat(b.r(200, 240)).gap(b.r(140, 172)).flat(b.r(380, 440));
  }),
  S("ledge-up", [2, 3, 4], 3, (b) => {
    b.flat(b.r(200, 240)).gap(b.r(90, 120), -b.r(60, 95)).flat(b.r(340, 400));
  }, -1),
  S("ledge-down", [2, 4], 2, (b) => {
    b.flat(b.r(200, 240)).gap(b.r(130, 175), b.r(80, 150)).flat(b.r(320, 380));
  }, 1),
  S("star-ridge", [2, 4], 3, (b) => {
    b.flat(b.r(440, 500)).step(-b.r(50, 70)).flat(b.r(520, 580));
    b.enemy("star", b.x - b.r(60, 110));
  }, -1),
  S("switchback", [2, 4], 3, (b) => {
    const h = b.r(55, 70);
    b.flat(160).step(-h).flat(b.r(280, 320)).step(-h).flat(b.r(280, 320)).step(-h).flat(b.r(260, 300));
  }, -1),
  S("cliff-star", [2, 3], 4, (b) => {
    b.flat(b.r(220, 260)).gap(b.r(110, 140)).flat(b.r(720, 780));
    b.enemy("star", b.x - b.r(60, 100));
  }),
  S("descent", [2, 3], 2, (b) => {
    b.flat(120).ramp(b.r(260, 320), b.r(70, 100)).flat(b.r(140, 180)).ramp(b.r(240, 280), b.r(50, 80)).flat(160);
  }, 1),

  // ── Ancient village: bridges, narrow paths, mixed enemies
  S("broken-bridge", [3, 4], 3, (b) => {
    b.flat(140).bridge(b.r(150, 190)).gap(b.r(80, 105)).bridge(b.r(150, 190)).gap(b.r(80, 105)).bridge(b.r(180, 220)).flat(220);
  }),
  S("stepping-stones", [3, 4], 3, (b) => {
    b.flat(160);
    const n = b.r(3, 4);
    for (let i = 0; i < n; i++) b.gap(Math.round(b.J * b.rng.range(0.55, 0.62))).flat(b.r(190, 215), "stone");
    b.gap(Math.round(b.J * 0.55)).flat(b.r(260, 300));
  }),
  S("narrow-ledges", [3, 4], 4, (b) => {
    b.flat(160);
    for (let i = 0; i < 3; i++) {
      const dy = b.r(-35, 35);
      b.gap(Math.round(b.J * (dy < 0 ? 0.42 : 0.5) + b.r(-8, 8)), dy).flat(b.r(195, 220), "ledge");
    }
    b.gap(Math.round(b.J * 0.45), b.r(-20, 20)).flat(b.r(260, 300));
  }),
  S("village-gauntlet", [3, 4], 4, (b) => {
    b.flat(b.r(1180, 1260));
    b.enemy("sword", 380 + b.r(0, 40));
    b.rock(700 + b.r(0, 40), "lantern");
    b.enemy("knife", b.x - b.r(60, 100));
  }),
  S("bridge-duel", [3], 3, (b) => {
    b.flat(140).bridge(b.r(560, 620)).flat(160);
    b.enemy("sword", 140 + b.r(380, 460));
  }),

  // ── Mountain temple: elevation, combinations, faster attacks
  S("temple-stairs", [4], 4, (b) => {
    b.flat(160);
    for (let i = 0; i < 3; i++) b.step(-b.r(45, 60)).flat(b.r(270, 310), "stair");
    b.flat(b.r(240, 280), "stair");
    b.enemy("sword", b.x - b.r(60, 100));
  }, -1),
  S("leap-duel", [4], 4, (b) => {
    b.flat(b.r(200, 240)).gap(b.r(120, 150)).flat(b.r(560, 620));
    b.enemy("sword", b.x - b.r(100, 160));
  }),
  S("star-and-sword", [4], 5, (b) => {
    b.flat(b.r(1180, 1260));
    b.enemy("sword", 420 + b.r(0, 40));
    b.enemy("star", b.x - b.r(60, 100));
  }),
  S("high-knife", [4], 4, (b) => {
    b.flat(b.r(220, 260)).gap(b.r(90, 115), -b.r(60, 80)).flat(b.r(640, 700));
    b.enemy("knife", b.x - b.r(60, 100));
  }, -1),
  S("temple-drop", [4], 3, (b) => {
    b.flat(b.r(180, 220)).gap(b.r(120, 160), b.r(110, 160)).flat(b.r(360, 420));
    b.rock(b.x - b.r(120, 180), "lantern");
  }, 1),

  // ── Campaign-only designs (stages: [] keeps them out of the endless journey)
  // Autumn Valley: rolling ground and wooden bridges
  S("leaf-bridge", [], 2, (b) => {
    b.flat(b.r(160, 200)).bridge(b.r(200, 240)).gap(b.r(80, 100)).bridge(b.r(220, 260)).flat(b.r(380, 430));
    b.enemy("sword", b.x - b.r(80, 130));
  }),
  S("valley-rise", [], 2, (b) => {
    const h = b.r(45, 65);
    b.flat(100).ramp(b.r(240, 280), -h).flat(b.r(120, 160)).gap(b.r(80, 100)).flat(b.r(160, 200)).ramp(b.r(240, 280), h).flat(b.r(140, 180));
  }),
  // Old Village: up onto the rooftops, across, and down again
  S("rooftops", [], 3, (b) => {
    b.flat(b.r(180, 220));
    b.gap(b.r(80, 100), -b.r(60, 75)).flat(b.r(230, 270), "roof");
    b.gap(b.r(85, 110), b.r(-20, 20)).flat(b.r(220, 260), "roof");
    b.gap(b.r(85, 110), b.r(-20, 20)).flat(b.r(220, 260), "roof");
    b.gap(b.r(100, 130), b.r(70, 90)).flat(b.r(300, 340));
  }),
  S("roof-knife", [], 4, (b) => {
    b.flat(b.r(180, 220));
    b.gap(b.r(80, 100), -b.r(55, 70)).flat(b.r(260, 300), "roof");
    b.gap(b.r(85, 105), b.r(-15, 15)).flat(b.r(560, 620), "roof");
    b.enemy("knife", b.x - b.r(60, 100));
    b.gap(b.r(100, 120), b.r(60, 80)).flat(b.r(280, 320));
  }),
  S("watchtower-lane", [], 3, (b) => {
    b.flat(b.r(220, 260));
    b.rock(b.x, "lantern");
    b.flat(b.r(360, 420));
    b.enemy("sword", b.x - b.r(80, 120));
    b.flat(b.r(160, 200));
  }),
  // Moving duels: long, readable ground with gentle rises, never a gap
  S("duel-road", [], 0, (b) => {
    b.flat(b.r(500, 700));
    const h = b.r(-30, 30);
    b.ramp(b.r(420, 520), h).flat(b.r(400, 600)).ramp(b.r(420, 520), -h);
  }),
];

/** A breather used when nothing else validates (should be rare). */
export const SAFE_SEGMENT: Segment = S("breather", [0, 1, 2, 3, 4], 0, (b) => {
  b.flat(480);
});
