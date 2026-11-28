import type { LevelDef } from "./sim/campaign";

/**
 * Stars: up to three per level, kept at their best. Each is one plain goal the player can read before playing.
 *  - a run with foes:    clear it · clear it without losing a life · …and cut down every foe
 *  - a run without foes (the Spirit Realm) and the ghost army: clear it · lose at most one life · lose none
 *  - a duel:             win · win with half your health or more · win without taking a hit
 */
export type StarKind = "run" | "survive" | "duel" | "harvest";
type StarLevel = Pick<LevelDef, "kind" | "horde" | "noFoes"> & { bosses?: LevelDef["bosses"] };
export function starKind(l: StarLevel): StarKind {
  // the sensei: the lesson can't be won, so only the final form's blows count
  if (l.bosses?.includes("sensei")) return "harvest";
  return l.kind === "boss" ? "duel" : l.horde || l.noFoes ? "survive" : "run";
}
export function starGoals(l: StarLevel): [string, string, string] {
  switch (starKind(l)) {
    case "harvest":
      return ["Defeat the sensei", "Take 3 hits or less", "Take no hits"];
    case "duel":
      return ["Win the duel", "Win at half health", "Take no hits"];
    case "survive":
      return [l.horde ? "Hold the line" : "Reach the end", "Lose one life max", "Lose no lives"];
    default:
      return ["Clear the level", "Lose no lives", "Cut down every foe"];
  }
}
export interface StarRun {
  /** lives lost on the way (continues) */
  livesLost: number;
  /** foes cut down / foes on the course (runs) */
  kills: number;
  foes: number;
  /** a duel: health left (0…1) and hits taken */
  life?: number;
  taken?: number;
}
/** which of the three goals this win met (each star needs the one before it) */
export function starsFor(l: StarLevel, r: StarRun): { stars: number; met: [boolean, boolean, boolean] } {
  let met: [boolean, boolean, boolean];
  switch (starKind(l)) {
    case "duel":
      met = [true, (r.life ?? 0) >= 0.5, r.taken === 0];
      break;
    case "harvest":
      met = [true, (r.taken ?? 0) <= 3, r.taken === 0];
      break;
    case "survive":
      met = [true, r.livesLost <= 1, r.livesLost === 0];
      break;
    default:
      met = [true, r.livesLost === 0, r.livesLost === 0 && r.foes > 0 && r.kills >= r.foes];
  }
  // (a flawless duel has more than half its health; no lives lost is at most one)
  const stars = met[2] ? 3 : met[1] ? 2 : 1;
  return { stars, met };
}
