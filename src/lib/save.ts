/** Local persistence for KAGE (separate key from ORBIT). */
const KEY = "kage.save.v1";

export interface SaveData {
  version: 1;
  bestScore: number;
  bestDistance: number;
  bestCombo: number;
  totalKills: number;
  runs: number;
  furthestStage: number;
  volume: number;
  muted: boolean;
  seenTutorial: boolean;
}

const DEFAULTS: SaveData = {
  version: 1, bestScore: 0, bestDistance: 0, bestCombo: 0, totalKills: 0, runs: 0, furthestStage: 0, volume: 0.8, muted: false, seenTutorial: false,
};

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<SaveData>) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeSave(d: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* private mode: play on without saving */
  }
}

export interface RunResult {
  score: number;
  distance: number;
  kills: number;
  bestCombo: number;
  stagesCleared: number;
  stage: number;
  cause: string;
}

export function recordRun(d: SaveData, r: RunResult) {
  const next: SaveData = {
    ...d,
    runs: d.runs + 1,
    totalKills: d.totalKills + r.kills,
    bestScore: Math.max(d.bestScore, r.score),
    bestDistance: Math.max(d.bestDistance, r.distance),
    bestCombo: Math.max(d.bestCombo, r.bestCombo),
    furthestStage: Math.max(d.furthestStage, r.stage),
    seenTutorial: true,
  };
  writeSave(next);
  return { save: next, newBestScore: r.score > d.bestScore && r.score > 0, newBestDistance: r.distance > d.bestDistance };
}
