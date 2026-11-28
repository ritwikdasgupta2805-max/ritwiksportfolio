/**
 * Ground-planted locomotion shared by every character.
 *
 * Feet are world objects: a planted foot stays exactly where it landed until the
 * body has carried past it, then it swings to a new plant ahead of the body in
 * the direction of travel. Steps are driven by the body's real world velocity,
 * so a character can never run while standing still, slide while its legs are
 * still, or moonwalk: moving opposite to where it faces simply produces
 * backward steps. Legs are then solved with two-bone IK onto the feet.
 *
 * Pure TypeScript (no Phaser) so it can be tested headless.
 */
export interface GaitSpec {
  /** distance between consecutive footfalls at a run */
  stride: number;
  /** stride at a walk (slow speeds) */
  walkStride: number;
  /** how high the swinging foot lifts */
  lift: number;
  /** below this speed the character stands and only re-plants when stretched */
  standSpeed: number;
  /** heavy characters bob more and stamp their feet */
  heavy: number;
}

export interface Foot {
  x: number;
  /** world x the swing started from / will land at */
  from: number;
  to: number;
  /** 0 = planted, 0…1 = swinging */
  swing: number;
  lift: number;
}

export interface GaitOut {
  /** foot positions relative to the hips, world units (x along world, y down from hip height) */
  front: { x: number; y: number };
  back: { x: number; y: number };
  /** body bob (down positive) from the step rhythm */
  bob: number;
  /** -1 … 1: how much the character is moving backwards relative to its facing */
  backward: number;
  speed: number;
  /** a foot landed this frame (for dust / footfall sound) */
  footfall: number | null;
  /** which drawn feet are in the air (a held drawing may freeze these; planted feet never move) */
  frontSwing: boolean;
  backSwing: boolean;
}

export class Gait {
  feet: [Foot, Foot];
  private vx = 0;
  private lastX: number | null = null;
  private lead = 0;
  private wasGrounded = true;
  /** stride clock (0…1 per two steps), advanced by distance: foot 0 lifts at 0, foot 1 at 0.5 */
  private phase = 0;
  private phased = false;
  private phasedDir = 1;

  constructor(public spec: GaitSpec, x = 0) {
    this.feet = [
      { x: x + 4, from: x, to: x + 4, swing: 0, lift: 0 },
      { x: x - 4, from: x, to: x - 4, swing: 0, lift: 0 },
    ];
  }

  reset(x: number) {
    this.feet[0] = { x: x + 4, from: x, to: x + 4, swing: 0, lift: 0 };
    this.feet[1] = { x: x - 4, from: x, to: x - 4, swing: 0, lift: 0 };
    this.lastX = x;
    this.vx = 0;
    this.phased = false;
  }

  /**
   * @param hipX world x of the hips this frame
   * @param facing +1 right, -1 left
   * @param grounded false while airborne (feet follow the body, tucked by the pose)
   */
  update(hipX: number, dt: number, facing: number, grounded = true): GaitOut {
    const s = this.spec;
    if (this.lastX === null) this.reset(hipX);
    const prevHip = this.lastX!;
    if (dt > 0) {
      const v = (hipX - this.lastX!) / dt;
      // a teleport (vanish, respawn) is not a step
      if (Math.abs(v) > 4000) this.reset(hipX);
      else this.vx += (v - this.vx) * Math.min(1, dt * 14);
    }
    this.lastX = hipX;
    const speed = Math.abs(this.vx);
    const dir = this.vx >= 0 ? 1 : -1;
    let footfall: number | null = null;

    if (grounded && !this.wasGrounded) {
      // touch down in a scissor, one foot ahead and one behind, so the stride resumes alternating
      const [a, b] = this.feet;
      const aAhead = (a.x - b.x) * dir >= 0;
      const ahead = aAhead ? a : b, behindF = aAhead ? b : a;
      const st = s.walkStride + (s.stride - s.walkStride) * Math.min(1, Math.max(0, (speed - s.standSpeed) / 220));
      ahead.x = ahead.to = hipX + dir * st * 0.3;
      behindF.x = behindF.to = hipX - dir * st * 0.2;
      ahead.swing = behindF.swing = 0;
      ahead.lift = behindF.lift = 0;
      this.phased = false;
    }
    this.wasGrounded = grounded;
    if (!grounded) {
      // in the air both feet travel with the body; they re-plant on landing
      for (const f of this.feet) {
        f.x += this.vx * dt;
        f.swing = 0;
        f.to = f.x;
      }
      this.lead = 0;
      this.phased = false;
    } else if (speed > s.standSpeed) {
      footfall = this.phasedStep(hipX, Math.abs(hipX - prevHip), dir, speed);
    } else {
      this.phased = false;
      const run = Math.min(1, Math.max(0, (speed - s.standSpeed) / 220));
      const stride = s.walkStride + (s.stride - s.walkStride) * run;
      // swing time shortens as speed rises so the stance foot never has to slide
      const swingT = Math.max(0.08, Math.min(0.3, (stride / Math.max(speed, 1)) * 0.5));
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i];
        if (f.swing > 0) {
          f.swing = Math.min(1, f.swing + dt / swingT);
          // aim the landing where the hips will be by then, plus half a stride ahead
          const remain = (1 - f.swing) * swingT;
          f.to = hipX + this.vx * remain + dir * stride * 0.5 * (speed > s.standSpeed ? 1 : 0.35);
          const k = f.swing * f.swing * (3 - 2 * f.swing);
          f.x = f.from + (f.to - f.from) * k;
          f.lift = Math.sin(f.swing * Math.PI) * s.lift * (0.5 + 0.5 * run);
          if (f.swing >= 1) {
            f.swing = 0;
            f.lift = 0;
            f.x = f.to;
            footfall = i;
          }
        }
      }
      // start a step when a planted foot has been left too far behind the hips
      // (only one foot swings at a time, alternating)
      const other = (i: number) => this.feet[1 - i];
      const reach = (speed > s.standSpeed ? stride * 0.5 : s.walkStride * 0.45) + 2;
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i];
        if (f.swing > 0) continue;
        const behind = (hipX - f.x) * dir;
        const otherBehind = (hipX - other(i).x) * dir;
        // the foot further behind goes first. At speed both may be in the air (a run's flight
        // phase), but only half a swing apart, so the legs always alternate and never lock in step
        const o = other(i);
        if (behind > reach && behind >= otherBehind - 0.5 && (o.swing === 0 || o.swing >= 0.5)) {
          f.swing = 0.001;
          f.from = f.x;
        }
      }
      // standing still: if the stance is badly split, bring the feet back under the body
      if (speed < s.standSpeed * 0.5) {
        for (let i = 0; i < 2; i++) {
          const f = this.feet[i];
          if (f.swing > 0 || other(i).swing > 0) continue;
          if (Math.abs(hipX - f.x) > s.walkStride * 0.6) {
            f.swing = 0.001;
            f.from = f.x;
          }
        }
      }
    }

    // the leading foot (towards facing) is drawn as the near leg
    const a = this.feet[0], b = this.feet[1];
    const aFront = (a.x - b.x) * facing >= 0;
    if (aFront !== this.lead > 0) this.lead = aFront ? 1 : -1;
    const fr = aFront ? a : b, bk = aFront ? b : a;
    const swinging = a.swing > 0 || b.swing > 0;
    const run = Math.min(1, speed / 300);
    const bob = grounded ? (swinging ? -Math.sin(Math.max(a.swing, b.swing) * Math.PI) * (1.5 + 2.5 * s.heavy) * run : (1 + 2 * s.heavy) * run) : 0;
    return {
      front: { x: fr.x - hipX, y: -fr.lift },
      back: { x: bk.x - hipX, y: -bk.lift },
      bob,
      backward: speed > s.standSpeed ? (dir === facing ? 0 : 1) : 0,
      speed,
      footfall,
      frontSwing: fr.swing > 0 || !grounded,
      backSwing: bk.swing > 0 || !grounded,
    };
  }

  /**
   * Moving on the ground: a fixed rhythm. One stride clock, advanced by the distance the hips travel,
   * lifts each foot at the same point of the cycle, exactly half a cycle apart, so steps are always
   * even (no limp) and a planted foot never slides. Each step lands where the foot will sit centred
   * under the hips for its stance.
   */
  private phasedStep(hipX: number, dist: number, dir: number, speed: number): number | null {
    const s = this.spec;
    const run = Math.min(1, Math.max(0, (speed - s.standSpeed) / 220));
    const stride = s.walkStride + (s.stride - s.walkStride) * run;
    const L = 2 * stride;
    // swing share of the cycle: a walk keeps both feet down for a moment, a run has a flight phase
    const sw = 0.44 + 0.18 * run;
    const frac = (v: number) => v - Math.floor(v);
    if (!this.phased || dir !== this.phasedDir) {
      // start the clock with the foot that is further ahead just planted; the other one lifts next
      const [a, b] = this.feet;
      const aheadI = (a.x - b.x) * dir >= 0 ? 0 : 1;
      // pick up its stance where it really is under the hips (lands ahead, leaves behind)
      const d = (hipX - this.feet[aheadI].x) * dir;
      const u = Math.max(sw, Math.min(0.999, sw + (d + ((1 - sw) * L) / 2) / L));
      this.phase = aheadI * 0.5 + u;
      for (const f of this.feet) { f.swing = 0; f.lift = 0; f.to = f.x; }
      this.phased = true;
      this.phasedDir = dir;
      dist = 0;
    }
    this.phase = frac(this.phase + dist / L);
    let footfall: number | null = null;
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i];
      const u = frac(this.phase - i * 0.5);
      if (u < sw) {
        if (f.swing === 0) f.from = f.x;
        const w = u / sw;
        f.to = hipX + dir * ((sw - u) * L + ((1 - sw) * L) / 2);
        const k = w * w * (3 - 2 * w);
        f.x = f.from + (f.to - f.from) * k;
        f.lift = Math.sin(w * Math.PI) * s.lift * (0.5 + 0.5 * run);
        f.swing = Math.max(0.001, w);
      } else if (f.swing > 0) {
        f.x = f.to;
        f.swing = 0;
        f.lift = 0;
        footfall = i;
      }
    }
    return footfall;
  }

  /** world velocity the gait currently sees */
  get velocity() {
    return this.vx;
  }
}

/** Two-bone IK: knee position for a leg from hip to foot, bending towards `bendDir` (+1 forward of facing). */
export function legIK(hx: number, hy: number, fx: number, fy: number, a: number, b: number, bendDir: number) {
  const dx = fx - hx, dy = fy - hy;
  const d = Math.min(a + b - 0.01, Math.max(0.01, Math.hypot(dx, dy)));
  const base = Math.atan2(dy, dx);
  const A = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))));
  // knees point forward: choose the solution whose knee is towards bendDir
  const k1 = { x: hx + a * Math.cos(base - A), y: hy + a * Math.sin(base - A) };
  const k2 = { x: hx + a * Math.cos(base + A), y: hy + a * Math.sin(base + A) };
  const knee = (k1.x - hx) * bendDir > (k2.x - hx) * bendDir ? k1 : k2;
  // if the foot is out of reach, the leg is straight along the hip→foot line
  const ex = hx + (dx / Math.max(0.01, Math.hypot(dx, dy))) * (a + b);
  const ey = hy + (dy / Math.max(0.01, Math.hypot(dx, dy))) * (a + b);
  const reached = Math.hypot(dx, dy) <= a + b;
  return { knee, foot: reached ? { x: fx, y: fy } : { x: ex, y: ey } };
}
