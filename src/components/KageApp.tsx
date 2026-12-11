"use client";
import { clearFreeze, previousFreeze } from "@/game/crumbs";
import StoryPanels, { preloadStory } from "./StoryPanels";
import LevelLoader from "./LevelLoader";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CompleteStats, Hud, KageEvent, KageManager, OverStats } from "@/game/KageManager";
import { LEVELS, levelDef, type BossId, type WeaponId } from "@/game/sim/campaign";
import { BEAT_GAP, levelPalette } from "@/game/sim/levelPlan";
import { addCombat, loadSave, recordLevel, recordRun, writeSave, type SaveData } from "@/lib/save";
import { checkAchievements, type Achievement } from "@/game/achievements";
import Achievements, { AchievementToast } from "./Achievements";
import HomeOverlay from "./HomeOverlay";
import HudOverlay from "./HudOverlay";
import Controls from "./Controls";
import StageTitle from "./StageTitle";
import PauseOverlay from "./PauseOverlay";
import GameOver from "./GameOver";
import CampaignMap from "./CampaignMap";
import WeaponSelect from "./WeaponSelect";
import LevelComplete from "./LevelComplete";
import BossIntro from "./BossIntro";
import RoundBreak from "./RoundBreak";
import InnerVoice from "./InnerVoice";
import IntroSequence from "./IntroSequence";
import Epilogue, { KillCount, SpeechBubble } from "./Epilogue";
import ThoughtBubble, { type ThoughtId } from "./ThoughtBubble";
import SlashPanel, { preloadPanels } from "./SlashPanel";
import WeaponFound from "./WeaponFound";
import FightHud from "./FightHud";
import Victory, { VICTORY_MS } from "./Victory";
import { audio, FINALE_MUSIC, FIGHT_AMBIENT } from "@/game/audio/AudioManager";
import { prefs } from "@/game/prefs";
import Settings from "./Settings";
import TeachPrompt from "./TeachPrompt";
import AdStandIn from "./AdStandIn";
import { AD_AFTER_LEVELS, initAds, interstitial, privacyOptionsNeeded, rewarded, showPrivacyOptions } from "@/lib/ads";
import { RunCelebrations } from "./Celebrate";

type Screen = "home" | "map" | "arms" | "play" | "over" | "complete" | "round";

/** testing builds: always play the full opening (both story panels) and go straight into Level 1 */
const ALWAYS_FULL_INTRO = false;

/**
 * Running as the packaged app (not a web page)? Set NEXT_PUBLIC_APP_BUILD=1 for the app build; a Capacitor shell is
 * also recognised. In the app sound may play at once, so there is no "Tap to enter".
 */
function isApp() {
  try {
    if (process.env.NEXT_PUBLIC_APP_BUILD === "1") return true;
  } catch {
    /* (no build flag in the web build) */
  }
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

const EMPTY_HUD: Hud = { score: 0, distance: 0, combo: 0, multiplier: 1, kills: 0, stage: 0, sprinting: false, lives: 3, level: 0, place: "", weapon: null, arms: null, horde: null, duel: null, stand: false, fight: null };

export default function KageApp() {
  const host = useRef<HTMLDivElement>(null);
  const [mgr, setMgr] = useState<KageManager | null>(null);
  const [ready, setReady] = useState(false);
  const [save, setSave] = useState<SaveData | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [paused, setPaused] = useState(false);
  /** paused because the connection could not keep up with the scenery (ready: it has all arrived) */
  const [net, setNet] = useState<{ ready: boolean } | null>(null);
  /** the device was in trouble and the game paused itself: graphics reset, or memory running low */
  const [notice, setNotice] = useState<{ kind: "gpu" | "memory" | "power"; ready: boolean; failed?: boolean } | null>(null);
  const [hud, setHud] = useState<Hud>(EMPTY_HUD);
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const [title, setTitle] = useState<{ key: number; stage: number; name: string; kanji: string; loop: number; label?: string } | null>(null);
  const [over, setOver] = useState<{ stats: OverStats; newBest: boolean; prevBest: number } | null>(null);
  const [done, setDone] = useState<{ stats: CompleteStats; gained: ReturnType<typeof recordLevel>["gained"]; newBest: boolean; best: number } | null>(null);
  // the previous launch died mid-play (phones freeze or kill a page without any error): show its diary
  const [freeze, setFreeze] = useState<ReturnType<typeof previousFreeze>>(null);
  // read before the game starts writing a new diary (this effect is declared before the one that boots it)
  useEffect(() => {
    setFreeze(previousFreeze());
  }, []);
  /** full-screen panels during a level (the game paused behind them) */
  const [memoryPanels, setMemoryPanels] = useState<{ ids: string[]; holds: number[]; i: number } | null>(null);
  /** the sensei's fight, waiting behind its story pages */
  const [fightPages, setFightPages] = useState<{ ids: string[]; holds: number[] } | null>(null);
  /** the line just spoken in the sensei's fight */
  const soulTimers = useRef<number[]>([]);
  const [said, setSaid] = useState<{ id: string; who: "kage" | "sensei" | "oni" | "aki"; text: string; key: number } | null>(null);
  /** the words on black after the last level's ending */
  const [epilogue, setEpilogue] = useState<{ screens: string[][]; theEnd: boolean } | null>(null);
  /** the last level's ending: which step of it is playing (its words and pages), and the hold of its pages */
  const endStep = useRef<number | null>(null);
  const [storyHolds, setStoryHolds] = useState<number[] | null>(null);
  const runEnd = useCallback((i: number) => {
    const steps = levelDef(levelRef.current).ending ?? [];
    const st = steps[i];
    if (!st) {
      endStep.current = null;
      setEpilogue(null);
      setScreen("complete");
      return;
    }
    endStep.current = i;
    if ("words" in st) setEpilogue({ screens: st.words, theEnd: !!st.theEnd });
    else {
      setEpilogue(null);
      preloadStory(st.panels);
      setStoryHolds(st.holds);
      setStory(st.panels);
    }
  }, []);
  const [found, setFound] = useState<{ key: number; weapon: WeaponId } | null>(null);
  const [story, setStory] = useState<string[] | null>(null);
  const [fault, setFault] = useState<{ msg: string; lost: boolean } | null>(null);
  const [bossIntro, setBossIntro] = useState<{ key: number; id: BossId; order: number } | null>(null);
  /** level chosen on the map (0 = endless) */
  const [pick, setPick] = useState(0);
  const [panel, setPanel] = useState(0);
  const [panelArt, setPanelArt] = useState("");
  // (the cut panels are fetched once a level is under way, so the one that comes is already there)
  useEffect(() => {
    if (screen === "play") preloadPanels();
  }, [screen]);
  const [voice, setVoice] = useState<{ key: number; id: BossId } | null>(null);
  /** KAGE's thought, five seconds into Level 1 */
  const [thought, setThought] = useState<{ key: number; id: ThoughtId; life: number } | null>(null);
  const thoughtTimer = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clearThoughts = useCallback(() => {
    thoughtTimer.current.forEach(clearTimeout);
    thoughtTimer.current = [];
    setThought(null);
  }, []);
  /** Level 1: "Vengeance." at 5 s for 3 s; five seconds after it goes, "I'll kill them all." for 5 s */
  // thoughts and memories now come from the road itself: each has a quiet stretch, and the bubble
  // appears when he steps onto it (see the "rest" event); this only clears any left from a previous run
  const scheduleThought = useCallback((_level: number) => {
    clearThoughts();
    // fetch this level's story panels ahead of time
    for (const st of levelDef(_level).story ?? []) if (st.panels) preloadStory(st.panels);
  }, [clearThoughts]);
  // the story has the stage: opponents hold off while a thought or panel is up
  useEffect(() => {
    mgr?.setCalm(!!thought || panel > 0);
  }, [mgr, thought, panel]);
  const [round, setRound] = useState<{ stats: CompleteStats; won: BossId; next: BossId; round: number; rounds: number } | null>(null);
  /** the opening on launch: both images the first time, the first image after that */
  // first run only: the screen stays dark while the buttons arrive (JUMP, then SLASH, then SPRINT), then the game starts
  // null = not happening; 0 = dark, waiting for the doors; 1..3 = buttons up; 4 = the game kicks in
  const [reveal, setReveal] = useState<number | null>(null);
  /** a duel won: the defeat painting and KAGE WINS (the level's end waits for it) */
  const [victory, setVictory] = useState<{ boss: string; flawless: boolean } | null>(null);
  const victoryUntil = useRef(0);
  /** a level's opening panels (before its first step) */
  const [opening, setOpening] = useState<{ panels: string[]; holds?: number[] } | null>(null);
  /** a level is loading (the loading screen covers it until its opening scene is complete) */
  const [loading, setLoading] = useState<{ level: number; key: number; ready: boolean } | null>(null);
  const endLoading = useCallback(() => {
    setLoading(null);
    mgrRef.current?.loaderHold(false);
  }, []);
  useEffect(() => {
    if (!loading || loading.ready || !mgr) return;
    const id = window.setInterval(() => {
      // two frames after it reports ready, so the frame under the fade is the finished one
      // (never stuck behind it: after 20 s the level is shown however far it got)
      if (mgr.levelReady() || Date.now() - loading.key > 20000) window.setTimeout(() => setLoading((l) => (l && l.key === loading.key ? { ...l, ready: true } : l)), 60);
    }, 100);
    return () => window.clearInterval(id);
  }, [loading, mgr]);
  const revealRef = useRef<number | null>(null);
  revealRef.current = reveal;
  const [intro, setIntro] = useState<"full" | "short" | null>(() => {
    if (typeof window === "undefined") return null;
    if (/demo=1|rig=1|bossart=|cast=1|nointro=1/.test(window.location.search)) return null;
    const q = new URLSearchParams(window.location.search).get("intro");
    if (q === "short") return "short";
    // TESTING: the full opening plays on every launch. Set ALWAYS_FULL_INTRO to false for release.
    if (ALWAYS_FULL_INTRO || q === "full") return "full";
    return loadSave().introCompleted ? "short" : "full";
  });
  // the web: browsers play no sound until the page is touched, so the cover waits behind "Tap to enter" (the tap lets
  // the sting and the music play as the cover comes). An app may play sound at once: no gate there.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [achOpen, setAchOpen] = useState(false);
  /** achievements just earned, waiting for their toast */
  const [achToasts, setAchToasts] = useState<Achievement[]>([]);
  /**
   * The ads between levels: after chapters 2, 4, 6, 8, 9 and 10, once the player leaves the win card (whichever
   * way), the ad plays, then the game goes where they chose. Once per win.
   */
  const adDone = useRef<unknown>(null);
  const afterLevelAd = (go: () => void) => {
    if (!done || !AD_AFTER_LEVELS.has(done.stats.level) || adDone.current === done) return go();
    adDone.current = done;
    void interstitial().then(go);
  };
  const nextToast = useCallback(() => setAchToasts((q) => q.slice(1)), []);
  /** record whatever a save now shows earned, and queue its toasts */
  const award = (sv: SaveData): SaveData => {
    const r = checkAchievements(sv);
    if (!r.fresh.length) return sv;
    writeSave(r.save);
    setAchToasts((q) => [...q, ...r.fresh]);
    return r.save;
  };
  // (the web's stand-in for rewarded ads; the app plays real ones)
  const [isAppBuild] = useState(() => typeof window !== "undefined" && isApp());
  const [teach, setTeach] = useState<"jump" | "slash" | null>(null);
  const [gate, setGate] = useState(() => intro !== null && !isApp());
  // the app's ads start once the home screen is up (EU/UK players see Google's consent question here, not mid-run)
  useEffect(() => {
    if (screen === "home" && intro === null && !gate) void initAds();
  }, [screen, intro, gate]);
  const enter = useCallback(() => {
    audio.unlock();
    setGate(false);
  }, []);
  const mgrRef = useRef<KageManager | null>(null);
  const saveRef = useRef<SaveData | null>(null);
  saveRef.current = save;
  const levelRef = useRef(0);

  useEffect(() => {
    {
      // (achievements an older save has already earned are recorded quietly, without toasts)
      const s0 = checkAchievements(loadSave()).save;
      writeSave(s0);
      setSave(s0);
      // the levels set before the game itself is up (the menus' music plays from the start)
      audio.setVolume(s0.volume);
      audio.setMusicVolume(s0.musicVolume);
      audio.setMuted(s0.muted);
      prefs.haptics = s0.haptics;
      prefs.calm = s0.calm;
    }
    let m: KageManager | null = null;
    let off = () => {};
    let cancelled = false;
    import("@/game/KageManager").then(({ KageManager }) => {
      if (cancelled || !host.current) return;
      m = new KageManager(host.current);
      const s = loadSave();
      m.setVolume(s.volume);
      m.setMuted(s.muted);
      off = m.on((e: KageEvent) => {
        if (e.type === "ready") {
          setReady(true);
          // ?story=1 plays the sensei panels straight away (to preview them without the level)
          if (/[?&]story=1/.test(window.location.search)) {
            const ps = levelDef(4).epilogue?.panels;
            if (ps) { preloadStory(ps); setTimeout(() => setStory(ps), 1200); }
          }
          // ?panels=a,b plays any story panels straight away (a preview of a level's panels without the level)
          const pv = new URLSearchParams(window.location.search).get("panels");
          if (pv) { const ids = pv.split(",").filter(Boolean); preloadStory(ids); setTimeout(() => setStory(ids), 1200); }
        }
        else if (e.type === "fault") setFault((f) => f ?? { msg: e.msg, lost: !!e.lost });
        else if (e.type === "teach") {
          setTeach(e.what);
          if (e.what) audio.tick();
          // both lessons given: never again
          if (!e.what && e.left === 0) {
            const prev = saveRef.current ?? loadSave();
            const next = { ...prev, seenTutorial: true };
            writeSave(next);
            setSave(next);
          }
        }         else if (e.type === "fightSay") {
          setSaid({ id: e.id, who: e.who, text: e.text, key: Date.now() });
        }
        else if (e.type === "fightStory") {
          const ids = e.id === "sacrifice" ? ["level10_mid_01", "level10_mid_02", "level10_mid_03"] : ["level10_mid_04"];
          const holds = e.id === "sacrifice" ? [7000, 7000, 8000] : [5000];
          mgrRef.current?.hold(true);
          setFightPages({ ids, holds });
        }
        else if (e.type === "panel") {
          // the panel takes the screen: any thought bubble gives way
          setThought(null);
          setTitle(null);
          setPanelArt(e.art);
          setPanel(performance.now());
        }
        else if (e.type === "hud") setHud(e.hud);
        else if (e.type === "pause") {
          setPaused(e.paused);
          if (!e.paused) setNet(null);
        }
        else if (e.type === "net") setNet(e.slow ? { ready: e.ready } : null);
        else if (e.type === "notice") setNotice(e.kind ? { kind: e.kind, ready: e.ready, failed: e.failed } : null);
        else if (e.type === "stage" && levelRef.current > 0) setTitle({ key: performance.now(), stage: e.stage, name: e.name, kanji: e.kanji, loop: e.loop, label: e.label });
        else if (e.type === "pickup") {
          // found on the path: it is his from now on
          const prev = saveRef.current ?? loadSave();
          if (!prev.campaign.unlockedWeapons.includes(e.weapon)) {
            const next = { ...prev, campaign: { ...prev.campaign, unlockedWeapons: [...prev.campaign.unlockedWeapons, e.weapon] } };
            writeSave(next);
            saveRef.current = next;
            setSave(next);
          }
          // (the shards need no card: the formation breaking and the blades rising over his head say it)
          if (e.weapon !== "obsidian-shards") setFound({ key: performance.now(), weapon: e.weapon });
        }
        else if (e.type === "boss" && e.quiet) {
          // she simply appears: no card, no words
          setTitle(null);
        }
        else if (e.type === "boss") {
          // the duel splash owns the screen: the stage title gives way
          setTitle(null);
          setBossIntro({ key: performance.now(), id: e.id, order: e.order });
          setVoice({ key: performance.now(), id: e.id });
        }
        else if (e.type === "restCue") {
          const stop = levelDef(levelRef.current).story?.[e.i];
          if (stop?.panels && !stop.stop) {
            // a longer walk lets him walk a little longer first (always well inside the stretch)
            const wait = Math.max(0, Math.min(2000, ((stop.walk ?? 3) - 3) * 1000));
            const ids = stop.panels, holds = ids.map((_, i) => (stop.holds?.[i] ?? 3) * 1000);
            thoughtTimer.current.push(setTimeout(() => {
              mgrRef.current?.hold(true);
              setMemoryPanels({ ids, holds, i: e.i });
            }, wait));
          }
        }
        else if (e.type === "restHalt") {
          // he has stopped, the sky of eyes fully up: five seconds looking at it, then the panels
          const stop = levelDef(levelRef.current).story?.[e.i];
          if (stop?.panels && stop.stop) {
            const ids = stop.panels, holds = ids.map((_, i) => (stop.holds?.[i] ?? 3) * 1000);
            thoughtTimer.current.push(setTimeout(() => {
              mgrRef.current?.hold(true);
              setMemoryPanels({ ids, holds, i: e.i });
            }, 5000));
          }
        }
        else if (e.type === "rest") {
          // one stop, its beats one after another while he walks
          const stop = levelDef(levelRef.current).story?.[e.i];
          if (stop?.panels) {
            // he slows, walks for a couple of seconds, then the doors close on the memory
            clearThoughts();
            const ids = stop.panels;
            const holds = ids.map((_, i) => (stop.holds?.[i] ?? 3) * 1000);
            preloadStory(ids);
            // (a stop's panels wait for him to come to a standstill: restHalt; a walking stop's for restCue)
          } else if (stop) {
            clearThoughts();
            let t = 0;
            for (const b of stop.beats) {
              thoughtTimer.current.push(setTimeout(() => setThought({ key: performance.now(), id: b.id as ThoughtId, life: b.life * 1000 }), t * 1000));
              t += b.life + BEAT_GAP;
            }
          }
        } else if (e.type === "epilogue") {
          const lv = levelDef(levelRef.current);
          if (lv.epilogue?.panels) preloadStory(lv.epilogue.panels);
          if (lv.outro?.panels) preloadStory(lv.outro.panels);
        }
        else if (e.type === "fell") {
          const prev = saveRef.current ?? loadSave();
          if (e.score > prev.bestScore || e.distance > prev.bestDistance) {
            const next = { ...prev, bestScore: Math.max(prev.bestScore, e.score), bestDistance: Math.max(prev.bestDistance, e.distance) };
            writeSave(next);
            setSave(next);
          }
        }
        else if (e.type === "over") {
          const prev = saveRef.current ?? loadSave();
          if (e.stats.level === 0) {
            const r = recordRun(prev, e.stats, { fresh: e.stats.freshKills, at: e.stats.runAt, again: e.stats.continued });
            setSave(award(r.save));
            // the Nightmare out of lives: the same card as the campaign (an ad for more lives, a new run, home)
            setOver({ stats: e.stats, newBest: r.newBestScore, prevBest: prev.bestScore });
          } else {
            setSave(award(addCombat(prev, e.stats.freshKills, e.stats.bestCombo)));
            setOver({ stats: e.stats, newBest: false, prevBest: 0 });
          }
          setScreen("over");
        } else if (e.type === "round") {
          setRound({ stats: e.stats, won: e.won, next: e.next, round: e.round, rounds: e.rounds });
          setScreen("round");
        } else if (e.type === "victory") {
          victoryUntil.current = performance.now() + VICTORY_MS;
          // the page that follows it, fetched while KAGE WINS plays
          const after = levelDef(levelRef.current).endStory?.panels;
          if (after) preloadStory(after);
          setVictory({ boss: e.boss, flawless: e.flawless });
        } else if (e.type === "complete") {
          // the victory painting first: the card comes up once it has played
          const wait = victoryUntil.current - performance.now();
          if (wait > 0) {
            const ev = e;
            setTimeout(() => onComplete(ev), wait);
            return;
          }
          onComplete(e);
        }
      });
      const onComplete = (e: Extract<KageEvent, { type: "complete" }>) => {
        {
          const prev = saveRef.current ?? loadSave();
          const lvl = levelDef(e.stats.level);
          const best = prev.campaign.levelBest[lvl.n] ?? 0;
          const r = recordLevel(prev, lvl.n, e.stats.score, lvl.unlocks, e.stats.stars ?? 1);
          r.save = award(addCombat(r.save, e.stats.kills, e.stats.bestCombo));
          setSave(r.save);
          setDone({ stats: e.stats, gained: r.gained, newBest: r.newBest, best });
          // he has reached the sensei: the story plays full screen first, then the level ends
          // (or, at the end of a walk-on, the artwork supplied for the end of the road: outro.panels)
          // the victory painting gives way once the ending is up (behind the story's closing doors, or the card)
          setTimeout(() => setVictory(null), 900);
          const endPanels = lvl.outro?.panels?.length ? lvl.outro.panels : lvl.endStory?.panels.length ? lvl.endStory.panels : lvl.epilogue?.panels;
          endStep.current = lvl.ending?.length ? -1 : null;
          if (lvl.ending) preloadStory(lvl.ending.flatMap((x) => ("panels" in x ? x.panels : [])));
          if (endPanels?.length) {
            m!.hold(true);
            setStoryHolds(null);
            setStory(endPanels);
          } else setScreen("complete");
        }
      };
      setMgr(m);
      mgrRef.current = m;
      const q = new URLSearchParams(window.location.search);
      if (q.get("demo") === "1") {
        levelRef.current = Number(q.get("level")) || 0;
        const go = () => (m!.ready ? (m!.demo(), setScreen("play")) : setTimeout(go, 50));
        go();
      }
      (window as unknown as { __kage: KageManager }).__kage = m;
    });
    return () => {
      cancelled = true;
      off();
      m?.destroy();
    };
  }, []);

  const resetRunUi = useCallback(() => {
    setHud(EMPTY_HUD);
    setTeach(null);
    setOver(null);
    setDone(null);
    setPaused(false);
    setBossIntro(null);
    setVoice(null);
    setPanel(0);
    thoughtTimer.current.forEach(clearTimeout);
    thoughtTimer.current = [];
    setThought(null);
    setFound(null);
    setMemoryPanels(null);
    setFightPages(null);
    setEpilogue(null);
    endStep.current = null;
  }, []);

  /** Begin a run: endless (level 0) or a campaign level, with the chosen weapon. */
  const begin = useCallback(
    (weapon: WeaponId | null, level: number, extraLife = false, doubleArms = false) => {
      if (!mgr) return;
      const s = saveRef.current ?? loadSave();
      const next = { ...s, campaign: { ...s.campaign, equipped: weapon } };
      writeSave(next);
      setSave(next);
      resetRunUi();
      setScreen("play");
      levelRef.current = level;
      // a daylit level draws its title bands light
      document.documentElement.dataset.day = level > 0 && levelDef(level).day ? "1" : "";
      // everything he has unlocked (the ghost army hands him all of it at once)
      mgr.setArsenal([...next.campaign.unlockedWeapons, ...(levelDef(Math.max(1, level)).introduces ? [levelDef(Math.max(1, level)).introduces!] : [])]);
      if (level === 0) mgr.start(weapon);
      // the very first run of Level 1 teaches the jump and the slash as they are first needed
      else mgr.startLevel(level, weapon, level > 1 ? levelPalette(levelDef(level - 1)) : undefined, level === 1 && !s.seenTutorial, extraLife, doubleArms);
      // the loading screen: the level waits behind it (Kage does not set off until it has lifted)
      // (the endless run too: the katana while its painting, grounds and music arrive)
      setLoading({ level, key: Date.now(), ready: false });
      mgr.loaderHold(true);
      scheduleThought(level);
      // a level that opens on story panels: the game waits behind them, then sets off
      const op = level > 0 ? levelDef(level).opening : undefined;
      // (the sensei's fight: its pages mid-fight, and its ending, fetched now)
      if (level > 0 && levelDef(level).bosses?.includes("sensei")) preloadStory(["level10_mid_01", "level10_mid_02", "level10_mid_03", "level10_mid_04", ...(levelDef(level).endStory?.panels ?? [])]);
      if (op) {
        preloadStory(op.panels);
        mgr.hold(true);
        setOpening(op);
      }
    },
    [mgr, resetRunUi, scheduleThought],
  );

  const play = useCallback(() => {
    const s = saveRef.current ?? loadSave();
    setPick(0);
    // nothing unlocked yet: the journey begins with the katana (knives arrive in the second world)
    if (!s.campaign.unlockedWeapons.length) begin(null, 0);
    else setScreen("arms");
  }, [begin]);

  /** the map, opened from a level: it centres on that level and marks it */
  const [mapFocus, setMapFocus] = useState<number | null>(null);
  const openMap = useCallback(() => {
    if (mgr) mgr.home();
    resetRunUi();
    setTitle(null);
    setMapFocus(levelRef.current > 0 ? levelRef.current : null);
    setScreen("map");
  }, [mgr, resetRunUi]);
  // from home and on launch the campaign opens at its beginning, chapter 1 (from a level: at that level)
  const openMapFromHome = useCallback(() => {
    levelRef.current = 0;
    openMap();
    setMapFocus(1);
  }, [openMap]);

  // the map's level card chose the level and the arms: straight into it
  const chooseLevel = useCallback((n: number, weapon: WeaponId | null, extraLife = false, doubleArms = false) => {
    const lvl = levelDef(n);
    const s = saveRef.current ?? loadSave();
    // a level that introduces a weapon hands it over before the run
    if (lvl.introduces && !s.campaign.unlockedWeapons.includes(lvl.introduces)) {
      const next = { ...s, campaign: { ...s.campaign, unlockedWeapons: [...s.campaign.unlockedWeapons, lvl.introduces], equipped: lvl.introduces } };
      writeSave(next);
      setSave(next);
      saveRef.current = next;
    }
    setPick(n);
    begin(weapon, n, extraLife, doubleArms);
  }, [begin]);

  /** the end of the first-ever opening: remember it, then straight into Level 1 */
  const enterFirstLevel = useCallback(() => {
    const s = saveRef.current ?? loadSave();
    const lvl = levelDef(1);
    let next: SaveData = { ...s, introCompleted: true };
    if (lvl.introduces && !next.campaign.unlockedWeapons.includes(lvl.introduces))
      next = { ...next, campaign: { ...next.campaign, unlockedWeapons: [...next.campaign.unlockedWeapons, lvl.introduces], equipped: lvl.introduces } };
    writeSave(next);
    saveRef.current = next;
    setSave(next);
    setPick(1);
    // (Level 1's opening pages play first, then the run)
    begin(next.campaign.equipped ?? null, 1);
  }, [begin]);

  // the doors have opened onto the dark: one button a second, then the game
  const revealing = useRef(false);
  const startReveal = useCallback(() => {
    if (revealing.current) return;
    setReveal((r) => (r === 0 ? 1 : r));
    revealing.current = true;
    setTimeout(() => setReveal((r) => (r === null ? r : 2)), 1000);
    setTimeout(() => setReveal((r) => (r === null ? r : 3)), 2000);
    setTimeout(() => {
      mgr?.hold(false);
      setReveal((r) => (r === null ? r : 4));
    }, 3000);
    setTimeout(() => {
      setReveal(null);
      revealing.current = false;
    }, 3700);
  }, [mgr]);

  const restart = useCallback(() => {
    if (!mgr) return;
    resetRunUi();
    setScreen("play");
    mgr.restart();
    scheduleThought(levelRef.current);
  }, [mgr, resetRunUi, scheduleThought]);

  const cont = useCallback(() => {
    if (!mgr) return;
    setOver(null);
    setPaused(false);
    setBossIntro(null);
    setVoice(null);
    setPanel(0);
    thoughtTimer.current.forEach(clearTimeout);
    thoughtTimer.current = [];
    setThought(null);
    setScreen("play");
    mgr.continueJourney();
    // a campaign level restarts from its beginning: its story panels play again
    if (levelRef.current > 0) scheduleThought(levelRef.current);
  }, [mgr, scheduleThought]);

  /** lives bought with an ad: back to the run (from where he fell, if he can get up there) */
  const revive = useCallback(() => {
    if (!mgr) return;
    setOver(null);
    setPaused(false);
    setScreen("play");
    mgr.revive();
  }, [mgr]);

  const home = useCallback(() => {
    if (!mgr) return;
    resetRunUi();
    setTitle(null);
    setScreen("home");
    mgr.home();
  }, [mgr, resetRunUi]);

  // the Android app's back button (the native shell asks; true: handled here, false: leave the app)
  useEffect(() => {
    const w = window as unknown as { __kageBack?: () => boolean };
    w.__kageBack = () => {
      if (story) return true;
      if (screen === "home") return false;
      if (screen === "play") {
        if (levelRef.current === 0) closeEndlessRef.current?.();
        else if (!paused) (audio.pauseCue(), mgrRef.current?.pause());
        return true;
      }
      home();
      return true;
    };
    return () => {
      delete w.__kageBack;
    };
  }, [screen, paused, story, home]);
  const closeEndlessRef = useRef<(() => void) | null>(null);

  /** the endless run's close button: its score kept (if it is the best), and home */
  const closeEndless = useCallback(() => {
    const h = hudRef.current;
    if (h && h.score > 0) {
      const prev = saveRef.current ?? loadSave();
      const r = recordRun(prev, { score: h.score, distance: h.distance, kills: h.kills, bestCombo: h.combo, stagesCleared: 0, stage: h.stage, cause: "quit" });
      setSave(award(r.save));
    }
    audio.tap();
    home();
  }, [home]);
  closeEndlessRef.current = closeEndless;

  const nextDuel = useCallback(() => {
    if (!mgr) return;
    setRound(null);
    setBossIntro(null);
    setVoice(null);
    setPanel(0);
    thoughtTimer.current.forEach(clearTimeout);
    thoughtTimer.current = [];
    setThought(null);
    setHud(EMPTY_HUD);
    setScreen("play");
    mgr.nextRound();
  }, [mgr]);

  const nextLevel = useCallback(() => {
    if (!done) return;
    const n = done.stats.level + 1;
    const lvl = levelDef(n);
    if (!lvl.ready) return;
    // on with the arms he carries (a level's new weapon in hand; from Level 5 the chain kunai for the knives)
    const s = saveRef.current ?? loadSave();
    const eq = s.campaign.equipped;
    const w = lvl.introduces ?? (eq === "knives" && n >= 5 ? (s.campaign.unlockedWeapons.includes("chain-kunai") ? "chain-kunai" : null) : eq);
    chooseLevel(n, w ?? null);
  }, [done, chooseLevel]);

  const updateSettings = useCallback(
    (patch: Partial<SaveData>) => {
      setSave((s) => {
        const next = { ...(s ?? loadSave()), ...patch };
        writeSave(next);
        if (patch.volume !== undefined) (mgr ? mgr.setVolume(patch.volume) : audio.setVolume(patch.volume));
        if (patch.musicVolume !== undefined) audio.setMusicVolume(patch.musicVolume);
        if (patch.haptics !== undefined) prefs.haptics = patch.haptics;
        if (patch.calm !== undefined) prefs.calm = patch.calm;
        if (patch.muted !== undefined) (mgr ? mgr.setMuted(patch.muted) : audio.setMuted(patch.muted));
        return next;
      });
    },
    [mgr],
  );

  // the menus' music: once the cover has gone, on every screen outside a level (home, the map, the arms, a level's
  // card); never on the cover (that is the sting's), under story pages or in play
  const menuMusic = (!intro && ready && !story && (screen === "home" || screen === "map" || screen === "arms" || screen === "complete"));
  useEffect(() => {
    if (/demo=1|rig=1|bossart=|cast=1/.test(window.location.search)) return;
    audio.setMenu(menuMusic);
  }, [menuMusic]);
  // the cover's sting (once per launch); and the first touch anywhere lets the browser play sound
  useEffect(() => {
    if (gate) return;
    if (intro) audio.startSting();
    else {
      // (the tap that leaves the cover is often the one that lets sound play: it still gets its sting)
      const t = setTimeout(() => audio.dropSting(), 1500);
      return () => clearTimeout(t);
    }
  }, [intro, gate]);
  useEffect(() => {
    // (iPhones count only a finished touch, a touchend or a click, as leave to play sound: every kind is listened to)
    const on = () => audio.unlock();
    const kinds = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;
    for (const k of kinds) window.addEventListener(k, on, { capture: true, passive: true });
    if (/[?&]debug=1|localhost/.test(window.location.href)) (window as unknown as { __audio: unknown }).__audio = audio;
    return () => {
      for (const k of kinds) window.removeEventListener(k, on, { capture: true });
    };
  }, []);
  const debugView = typeof window !== "undefined" && /rig=1|bossart=|cast=1/.test(window.location.search);
  const inCampaign = levelRef.current > 0;
  return (
    <div className="fixed inset-0 overflow-hidden bg-ink">
      <div ref={host} className="absolute inset-0" aria-hidden />
      {!isAppBuild && <AdStandIn />}
      {achOpen && save && <Achievements save={save} onClose={() => setAchOpen(false)} />}
      <AchievementToast queue={achToasts} onDone={nextToast} onOpen={() => (setAchToasts([]), setAchOpen(true))} />
      {settingsOpen && save && (
        <Settings
          values={{ volume: save.volume, musicVolume: save.musicVolume, muted: save.muted, haptics: save.haptics, calm: save.calm }}
          onChange={(p) => updateSettings(p)}
          onClose={() => setSettingsOpen(false)}
          onPrivacy={privacyOptionsNeeded() ? () => void showPrivacyOptions() : undefined}
        />
      )}
      {gate && (
        <button
          type="button"
          onClick={enter}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && enter()}
          autoFocus
          aria-label="Tap to enter"
          className="fade-in absolute inset-0 z-[60] flex flex-col items-center justify-center bg-ink text-paper outline-none"
          style={{ touchAction: "manipulation" }}
        >
          <span className="kanji-in font-brush text-[clamp(96px,32vw,150px)] leading-none text-paper/90 drop-shadow-[0_0_30px_rgba(200,64,47,0.35)]">影</span>
          <span className="wordmark-in mt-5 font-comic text-[22px] text-paper/85" style={{ animationDelay: "0.3s" }}>KAGE</span>
          <span className="hint mt-14 text-[12px] font-extrabold tracking-[0.34em] text-paper/70">TAP TO ENTER</span>
        </button>
      )}
      {intro && !gate && (
        <IntroSequence
          // the cover only: the raid and Aki's pages now open Level 1 itself, every time
          full={false}
          canEnter={ready && !!mgr}
          onEnter={
            // first launch: the full opening into Level 1; after that the cover, then the campaign map;
            // once the whole campaign is cleared, the cover, then home
            intro === "full" ? enterFirstLevel : (save?.campaign.cleared ?? loadSave().campaign.cleared) >= 10 ? () => setScreen("home") : openMapFromHome
          }
          onDone={() => {
            setIntro(null);
            if (revealRef.current === 0) startReveal();
          }}
        />
      )}
      {!ready && (
        <div className="absolute inset-0 grid place-items-center bg-ink">
          <div className="font-brush text-5xl text-paper/70">影</div>
        </div>
      )}
      {ready && screen === "home" && save && !debugView && (
        <HomeOverlay save={save} onPlay={() => (audio.tap(), play())} onCampaign={() => (audio.tap(), openMapFromHome())} onSettings={() => setSettingsOpen(true)} onAchievements={() => setAchOpen(true)} />
      )}
      {ready && screen === "map" && save && <CampaignMap
          save={save}
          focus={mapFocus}
          onSelect={chooseLevel}
          // (home holds only the campaign and the endless journey, which opens with the story's end: until then there is no home to go back to)
          onBack={save.campaign.cleared >= 10 ? () => (audio.sheetClose(), home()) : undefined}
          onSettings={() => setSettingsOpen(true)}
          onAchievements={() => setAchOpen(true)}
        />}
      {ready && screen === "arms" && save && <WeaponSelect save={save} level={pick} onBegin={(w) => (audio.begin(), begin(w, pick))} onBack={() => (audio.sheetClose(), setScreen(pick ? "map" : "home"))} />}
      {ready && screen === "play" && mgr && (
        <>
          {reveal !== null && (
            <div className="pointer-events-none absolute inset-0 z-[4] bg-black" style={{ opacity: reveal >= 4 ? 0 : 1, transition: "opacity 650ms ease-out" }} aria-hidden />
          )}
          {teach && !paused && <TeachPrompt what={teach} />}
          {(reveal === null || reveal >= 4) && (<><HudOverlay hud={hud} onPause={() => (audio.pauseCue(), mgr.pause())} muted={!!save?.muted} onMute={() => updateSettings({ muted: !save?.muted })} best={save?.bestScore ?? 0} onClose={levelRef.current === 0 ? closeEndless : undefined} />
          <RunCelebrations combo={hud.combo} score={hud.score} distance={hud.distance} kills={hud.kills} level={levelRef.current} length={levelRef.current > 0 ? levelDef(levelRef.current).length : 0} best={save?.bestScore ?? 0} endless={levelRef.current === 0} onCue={(k) => (k === "best" ? audio.unlockChime(0) : k === "combo" ? audio.starStamp(1, 0) : audio.stamp(0))} /></>)}
          {/* the same four buttons in the runner and in the fight (the fight reads them its own way) */}
          <Controls manager={mgr} showHints={false} weapon={reveal !== null && reveal < 4 ? null : hud.weapon} stand={hud.stand} shown={reveal === null ? 3 : Math.min(3, reveal)} arms={hud.arms} fightArms={hud.fightArms ?? null} cue={teach ?? (hud.fight?.phase === "finish" ? "slash" : hud.fight?.cue?.act ?? null)} level={levelRef.current} />
          {notice && (
            <SysNotice
              kanji={notice.kind === "gpu" ? "絵" : notice.kind === "power" ? "電" : "息"}
              title={notice.kind === "gpu" ? "Graphics interrupted" : notice.kind === "power" ? "Low Power Mode" : "Phone running low"}
              body={notice.kind === "power"
                ? "Your phone is saving battery by halving the game's frame rate, so fast scenes will look like they flicker. Turn it off in Settings → Battery for the smooth game, then resume."
                : notice.kind === "memory"
                ? "Your phone is short on memory, so the game paused and lightened its graphics. Your run is safe."
                : notice.failed
                  ? "The phone has not given the graphics back. Reload to carry on."
                  : notice.ready
                    ? "The graphics are back. Ready when you are."
                    : "The phone reset the game's graphics. Waiting for them to come back…"}
              ready={!!(notice.ready || notice.failed)}
              label={notice.failed ? "RELOAD" : notice.ready ? "RESUME" : "WAITING…"}
              onGo={() => (notice.failed ? window.location.reload() : (audio.resumeCue(), setNotice(null), mgr.resume()))}
            />
          )}
          {paused && net && (
            <SysNotice
              kanji="待"
              title="Slow connection"
              body={net.ready ? "Everything has arrived. Ready when you are." : "The game is paused while the rest of the level downloads, so nothing appears half-loaded."}
              ready={net.ready}
              label={net.ready ? "RESUME" : "LOADING…"}
              onGo={() => (audio.resumeCue(), mgr.resume())}
            />
          )}
          {paused && !net && !notice && save && (
            <PauseOverlay
              volume={save.volume}
              muted={save.muted}
              musicVolume={save.musicVolume}
              onVolume={(v) => updateSettings({ volume: v })}
              onMusicVolume={(v) => updateSettings({ musicVolume: v })}
              onMute={() => updateSettings({ muted: !save.muted })}
              onResume={() => (audio.resumeCue(), mgr.resume())}
              onHome={openMap}
              onSettings={() => setSettingsOpen(true)}
              save={save}
            />
          )}
        </>
      )}
      {hud.fight && screen === "play" && <FightHud fight={hud.fight} />}
      {said && hud.fight && screen === "play" && !fightPages && <SpeechBubble key={said.key} id={said.id} who={said.who} text={said.text} head={() => mgrRef.current?.fightHead() ?? null} onDone={() => setSaid(null)} />}
      {victory && screen === "play" && <Victory boss={victory.boss} flawless={victory.flawless} />}
      {found && screen === "play" && <WeaponFound key={`found-${found.key}`} weapon={found.weapon} onDone={() => setFound(null)} />}
      {title && screen === "play" && !opening && !loading && (reveal === null || reveal >= 4) && <StageTitle key={`title-${title.key}`} stage={title.stage} name={title.name} kanji={title.kanji} loop={title.loop} label={title.label} onDone={() => setTitle(null)} />}
      {freeze && screen !== "play" && (
        <div className="absolute inset-x-0 top-0 z-[61] flex justify-center p-3">
          <div className="pointer-events-auto max-w-[420px] border-[3px] border-ink bg-[#fff3e0] p-3 font-ui text-ink shadow-[5px_5px_0_#ff2a8a]">
            <div className="text-[20px] leading-none">LAST TIME THE GAME FROZE</div>
            <div className="mt-1 text-[12px] opacity-70">Screenshot this for the bug report.</div>
            <div className="mt-2 break-words font-mono text-[11px] leading-snug text-[#5a1a10]">
              {`level ${freeze.level ?? "?"} · ${freeze.m ?? "?"} m · ${freeze.fps ?? "?"} fps · ${freeze.dpr ?? "?"}x · comic ${freeze.comic ? "on" : "off"} · ${freeze.tex ?? "?"} tex · ground ${freeze.gnd ?? "?"} · ${freeze.objs ?? "?"} objs · ${freeze.gfx ?? "?"} gfx`}
              {freeze.boss ? ` · ${freeze.boss}` : ""}
              <br />
              {`last step: ${freeze.op ?? "—"} (${freeze.opAt && freeze.hb ? ((Number(freeze.hb) - Number(freeze.opAt)) / 1000).toFixed(1) + " s before the last heartbeat" : "no heartbeat"})`}
              <br />
              {typeof freeze.log === "string" && freeze.log && (
                <>
                  <br />
                  <span className="whitespace-pre-wrap">{`last steps:\n${freeze.log}`}</span>
                  <br />
                </>
              )}
              {`died ${freeze.hb ? Math.round((Date.now() - Number(freeze.hb)) / 60000) + " min ago" : "?"}`}
            </div>
            <button className="mt-2 border-[3px] border-ink bg-[#ffd21e] px-3 py-0.5 text-[16px]" onClick={() => { clearFreeze(); setFreeze(null); }}>GOT IT</button>
          </div>
        </div>
      )}
      {loading && screen === "play" && <LevelLoader key={loading.key} level={loading.level} ready={loading.ready} onGone={endLoading} />}
      {opening && screen === "play" && (
        <StoryPanels
          ids={opening.panels}
          hold={3000}
          holds={(opening.holds ?? []).map((h) => h * 1000)}
          straight
          bars
          overlay={opening.panels[3] === "level10_open_04" ? (pg, ms, rect) => (pg === 3 ? <KillCount total={(saveRef.current ?? loadSave()).totalKills} ms={ms} rect={rect} /> : null) : undefined}
          onShut={() => mgrRef.current?.hold(false)}
          onDone={() => setOpening(null)}
        />
      )}
      {fightPages && screen === "play" && (
        <StoryPanels
          ids={fightPages.ids}
          hold={3000}
          holds={fightPages.holds}
          straight
          bars
          onPage={(i) => {
            // the scream's page: KAGE screams, and the souls begin to pour into him (louder and louder, on into
            // the fight, until the flash)
            if (fightPages.ids[i] === "level10_mid_03") {
              audio.scream();
              audio.souls(0.15);
              soulTimers.current.forEach(clearTimeout);
              soulTimers.current = [1500, 3000, 4500, 6000].map((ms, j) => window.setTimeout(() => audio.souls(0.25 + j * 0.12), ms));
            }
          }}
          onShut={() => {
            mgrRef.current?.hold(false);
            mgrRef.current?.releaseFightStory();
          }}
          onDone={() => setFightPages(null)}
        />
      )}
      {memoryPanels && screen === "play" && (
        <StoryPanels
          ids={memoryPanels.ids}
          hold={3000}
          holds={memoryPanels.holds}
          straight
          bars
          onShut={() => {
            mgrRef.current?.hold(false);
            mgrRef.current?.releaseRest(memoryPanels.i);
          }}
          onDone={() => setMemoryPanels(null)}
        />
      )}
      {story && (
        <StoryPanels
          ids={story}
          hold={3000}
          holds={(storyHolds ?? levelDef(levelRef.current).outro?.holds ?? levelDef(levelRef.current).endStory?.holds ?? levelDef(levelRef.current).epilogue?.holds ?? []).map((h) => h * 1000)}
          straight
          bars
          onPage={(i) => {
            // the hairpin (after the burial): the end's music comes in slowly, and stays to the end
            if (story[i] === "level10_end_02") audio.musicFadeIn(FINALE_MUSIC, 7);
            // the Spirit Realm's end: the battle's ambience and its clash from the first page; once Kage finds Aki
            // (level7_end_10) only the ambience goes on
            if (i === 0 && story[0] === "level7_end_01") {
              audio.musicFadeIn(FIGHT_AMBIENT, 2.5);
              audio.fight(true);
            }
            if (story[i] === "level7_end_10") audio.fight(false);
          }}
          overlay={story.includes("level10_end_04") ? (pg, ms, rect) => (story[pg] === "level10_end_04" ? <KillCount graves total={(saveRef.current ?? loadSave()).totalKills} ms={ms} rect={rect} /> : null) : undefined}
          onShut={() => {
            audio.fight(false);
            // behind the shut doors: the end card goes up, then the doors open on it (the last level: its ending
            // goes on, words and pages)
            mgrRef.current?.hold(false);
            if (endStep.current !== null) runEnd(endStep.current + 1);
            else setScreen("complete");
          }}
          onDone={() => setStory(null)}
        />
      )}
      {epilogue && (
        <Epilogue
          key={endStep.current ?? 0}
          screens={epilogue.screens}
          theEnd={epilogue.theEnd}
          onDone={() => {
            if (endStep.current !== null) runEnd(endStep.current + 1);
            else {
              setEpilogue(null);
              setScreen("complete");
            }
          }}
        />
      )}
      {fault && (
        // something broke: show what (so it can be reported) and offer a way back, never a dead black screen
        <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/80 p-6">
          <div className="max-w-[90%] border-[4px] border-ink bg-[#fff3e0] p-4 font-ui text-ink shadow-[6px_6px_0_#ff2a8a]">
            <div className="text-[clamp(20px,5vmin,30px)] leading-none">{fault.lost ? "THE SCREEN DROPPED OUT" : "SOMETHING BROKE"}</div>
            <div className="mt-2 break-all font-mono text-[12px] leading-snug text-[#5a1a10]">{fault.msg}</div>
            <div className="mt-1 text-[12px] opacity-70">Screenshot this for the bug report.</div>
            <button className="pointer-events-auto mt-3 border-[3px] border-ink bg-[#ffd21e] px-4 py-1 text-[18px]" onClick={() => window.location.reload()}>TAP TO RELOAD</button>
            {!fault.lost && <button className="pointer-events-auto ml-2 mt-3 border-[3px] border-ink bg-white px-4 py-1 text-[18px]" onClick={() => setFault(null)}>KEEP PLAYING</button>}
          </div>
        </div>
      )}
      {bossIntro && screen === "play" && <BossIntro key={`boss-${bossIntro.key}`} id={bossIntro.id} order={bossIntro.order} onDone={() => setBossIntro(null)} />}
      {panel > 0 && screen === "play" && <SlashPanel key={`panel-${panel}`} src={panelArt} onDone={() => setPanel(0)} />}
      {thought && screen === "play" && mgr && !paused && <ThoughtBubble key={`thought-${thought.key}`} manager={mgr} id={thought.id} life={thought.life} onDone={() => setThought(null)} />}
      {voice && screen === "play" && <InnerVoice key={`voice-${voice.key}`} id={voice.id} onDone={() => setVoice(null)} />}
      {screen === "over" && over && save && (
        <GameOver
          stats={over.stats}
          newBest={over.newBest}
          prevBest={over.prevBest}
          save={save}
          onSecondChance={
            over.stats.livesLeft === 0 && mgr
              ? async () => {
                  if (!(await rewarded("second-chance"))) return false;
                  mgr.grantLives();
                  audio.resumeCue();
                  revive();
                  return true;
                }
              : undefined
          }
          adLives={mgr?.adLives ?? 3}
          onRestart={() => (audio.begin(), restart())} onContinue={() => (audio.resumeCue(), cont())} onHome={() => (audio.tap(), (inCampaign ? openMap : home)())} homeLabel={inCampaign ? "CAMPAIGN MAP" : "HOME"} />
      )}
      {screen === "round" && round && (
        <RoundBreak stats={round.stats} won={round.won} next={round.next} round={round.round} rounds={round.rounds} onNext={() => (audio.begin(), nextDuel())} onMap={() => (audio.tap(), openMap())} />
      )}
      {screen === "complete" && done && save && (
        <LevelComplete
          stats={done.stats}
          gained={done.gained}
          newBest={done.newBest}
          best={done.best}
          onNext={done.stats.level < LEVELS.length && levelDef(done.stats.level + 1).ready ? () => afterLevelAd(() => (audio.begin(), nextLevel())) : null}
          onReplay={() => afterLevelAd(() => (audio.begin(), begin(save.campaign.equipped, done.stats.level)))}
          onMap={() => afterLevelAd(() => (audio.tap(), openMap()))}
        />
      )}
    </div>
  );
}

/** a pause the game had to take itself (slow connection, memory, graphics): the same dark card as the rest */
function SysNotice({ kanji, title, body, ready, label, onGo }: { kanji: string; title: string; body: string; ready: boolean; label: string; onGo: () => void }) {
  // heard as well as seen: as it comes up, and (if it had to wait) as it becomes ready
  const wasReady = useRef(ready);
  useEffect(() => {
    audio.alert();
  }, []);
  useEffect(() => {
    if (ready && !wasReady.current) audio.alertReady();
    wasReady.current = ready;
  }, [ready]);
  return (
    <div className="fade-in absolute inset-0 z-[56] flex items-center justify-center bg-ink/70 p-6 backdrop-blur-[3px]" style={{ touchAction: "none" }}>
      <div className="rise-in w-full max-w-[320px] rounded-3xl bg-[#0d0c12] p-5 text-center text-paper shadow-[0_20px_60px_rgba(0,0,0,0.7)] ring-1 ring-paper/10">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#1a1016] font-brush text-[26px] leading-none text-vermilion ring-2 ring-vermilion/70">{kanji}</span>
        <div className="mt-3 font-comic text-[24px] leading-none">{title.toUpperCase()}</div>
        <div className="mt-2 text-[13.5px] font-medium leading-snug text-paper/70">{body}</div>
        {!ready && (
          <div className="mx-auto mt-4 h-[3px] w-32 overflow-hidden rounded-full bg-paper/10">
            <div className="h-full w-1/3 animate-[loadbar_1.1s_ease-in-out_infinite] rounded-full bg-vermilion" />
          </div>
        )}
        <button className={`mt-4 flex h-12 w-full items-center justify-center text-[16px] ${ready ? "btn-ink" : "rounded-full text-paper/40 ring-1 ring-paper/15"}`} disabled={!ready} onClick={onGo}>
          <span style={{ paddingLeft: "0.18em" }}>{label}</span>
        </button>
      </div>
    </div>
  );
}
