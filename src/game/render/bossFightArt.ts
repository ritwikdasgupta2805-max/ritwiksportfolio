/**
 * The bosses' fight sheets (no Phaser here, so the tests can draw a fight from the sim): which drawing goes with
 * which state of the fighter.
 */
/**
 * A fight sheet: 8 × 8 cells of 300 × 176, every cell anchored at the feet (x 150, y 168), one size throughout,
 * facing LEFT. Frames are cell indices (row × 8 + column). A move is its wind-up, its active and its recovery drawings,
 * each spread over that part of the move's time.
 */
export interface FightArt {
  key: string;
  url: string;
  /** standing height in the sheet (px) and on screen (world units, before FIG) */
  height: number;
  world: number;
  idle: number[];
  walk: number[];
  block: number[];
  low: number[];
  hit: number[];
  down: number[];
  getup: number[];
  dazed: number[];
  dead: number[];
  /** in the air: rising, falling (none: the stance) */
  rise?: number[];
  fall?: number[];
  /** somersaulting through the air (after take-off) */
  flip?: number[];
  /** an evasive move outside the fight (her backflip) */
  evade?: number[];
  moves: Partial<Record<string, { su: number[]; ac: number[]; rc: number[] }>>;
}
export const FW = 300, FH = 176, FX = 150, FY = 168;
const R = (row: number, ...cols: number[]) => cols.map((c) => row * 8 + c);

export const RONIN_FIGHT: FightArt = {
      key: "ronin-fight", url: "art/ronin-fight-v1.webp", height: 147, world: 140,
      idle: R(0, 0, 1, 2, 3, 4, 5, 6, 7), walk: R(1, 0, 1, 2, 3, 4, 5, 6, 7),
      block: R(5, 0, 1), low: R(5, 1), hit: R(5, 2, 3, 4), dazed: R(5, 5, 6, 7),
      down: R(6, 0, 1, 2, 3), getup: R(6, 4, 5, 6, 7), dead: R(7, 0, 1, 2, 3, 4, 5, 6, 7),
      moves: {
        r1: { su: R(2, 1), ac: R(2, 2, 3), rc: R(2, 3) },
        r2: { su: R(2, 3), ac: R(2, 4, 5), rc: R(2, 7) },
        r3: { su: R(2, 5), ac: R(2, 6), rc: R(2, 7, 7, 0) },
        rover: { su: R(3, 1, 2, 3, 4), ac: R(3, 5), rc: R(3, 6, 7, 0) },
        rthrust: { su: R(4, 1), ac: R(4, 2, 3), rc: R(4, 4, 0) },
        rlow: { su: R(4, 4), ac: R(4, 5, 6), rc: R(4, 7, 0, 0) },
      },
    };

export const KUNOICHI_FIGHT: FightArt = {
      key: "kunoichi-fight", url: "art/kunoichi-fight-v1.webp", height: 142, world: 104,
      idle: R(0, 0, 1, 2, 3, 4, 5, 6, 7), walk: R(1, 0, 1, 2, 3, 4, 5, 6, 7),
      block: R(6, 0, 1), low: R(6, 2, 3), hit: R(6, 4, 5, 6, 7), dazed: R(6, 5, 6),
      down: R(7, 0, 1, 2), getup: R(7, 3, 4), dead: R(7, 5, 6, 7),
      rise: R(5, 1), fall: R(5, 5), flip: R(5, 2, 3, 4, 5), evade: R(5, 1, 2, 3, 4, 5, 6),
      moves: {
        n1: { su: R(2, 1), ac: R(2, 2), rc: R(2, 7) },
        n2: { su: R(2, 2), ac: R(2, 3), rc: R(2, 4) },
        n3: { su: R(2, 4), ac: R(2, 5), rc: R(2, 6, 7, 7) },
        nkick: { su: R(3, 1), ac: R(3, 2), rc: R(3, 1, 3) },
        nkunai: { su: R(3, 4, 5), ac: R(3, 6), rc: R(3, 7) },
        nslide: { su: R(4, 1, 2), ac: R(4, 3, 4, 5), rc: R(4, 6, 7) },
        nflip: { su: R(5, 1), ac: R(5, 2, 3, 4), rc: R(5, 5, 6) },
        ndive: { su: R(5, 5), ac: R(2, 5), rc: R(5, 6) },
        njkick: { su: R(5, 1), ac: R(3, 2), rc: R(5, 5) },
      },
    };

export interface FightPose { state: string; move: string | null; t: number; back: boolean; low: boolean; walked: number; air: number; vy: number; dur: number; su?: number; ac?: number }

/** a move's drawing at time t: its wind-up, active and recovery drawings, each over its own part of the move */
export function moveFrame(m: { su: number[]; ac: number[]; rc: number[] }, t: number, span: number, su?: number, ac?: number) {
  const S = su ?? span * 0.4, A = ac ?? span * 0.15, Rc = Math.max(0.01, span - S - A);
  const pick = (fs: number[], k: number) => fs[Math.max(0, Math.min(fs.length - 1, Math.floor(k * fs.length)))];
  if (t < S) return pick(m.su, t / Math.max(0.01, S));
  if (t < S + A) return pick(m.ac, (t - S) / Math.max(0.01, A));
  return pick(m.rc, (t - S - A) / Rc);
}

/** the fight: the fighter's state, drawn from the fight sheet (idleT: a running clock for the loops) */
export function fightFrame(F: FightArt, v: FightPose, idleT: number) {
  const loop = (fs: number[], fps: number) => fs[Math.floor(idleT * fps) % fs.length];
  const once = (fs: number[], d: number) => fs[Math.max(0, Math.min(fs.length - 1, Math.floor((v.t / d) * fs.length)))];
  switch (v.state) {
    case "walk": {
      const n = F.walk.length, i = Math.floor(((v.walked / 140) % 1) * n);
      return F.walk[v.back ? n - 1 - i : i];
    }
    case "crouch":
      return F.low[0];
    case "block":
      return v.low ? F.low[F.low.length - 1] : F.block[Math.min(F.block.length - 1, Math.floor(v.t / 0.06))];
    case "jump":
      // take-off, then (where there is one) the flip through the air, then the tuck coming down
      if (v.t < 0.1 || !F.flip) return v.vy < 0 || !F.fall ? (F.rise ?? F.idle)[0] : F.fall[0];
      return F.flip[Math.min(F.flip.length - 1, Math.floor(((v.t - 0.1) / 0.45) * F.flip.length))];
    case "attack": {
      const m = v.move && F.moves[v.move];
      return m ? moveFrame(m, v.t, v.dur, v.su, v.ac) : F.idle[0];
    }
    case "hit":
      return once(F.hit, 0.32);
    case "down":
      return once(F.down, 0.45);
    case "getup":
      return once(F.getup, 0.4);
    case "dazed":
      return loop(F.dazed, 5);
    case "dead":
      return once(F.dead, 1.1);
    default:
      return loop(F.idle, 9);
  }
}
