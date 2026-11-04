"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CompleteStats, Hud, KageEvent, KageManager, OverStats } from "@/game/KageManager";
import { levelDef, type BossId, type WeaponId } from "@/game/sim/campaign";
import { levelPalette } from "@/game/sim/levelPlan";
import { loadSave, recordLevel, recordRun, writeSave, type SaveData } from "@/lib/save";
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

type Screen = "home" | "map" | "arms" | "play" | "over" | "complete";

const EMPTY_HUD: Hud = { score: 0, distance: 0, combo: 0, multiplier: 1, kills: 0, stage: 0, sprinting: false, lives: 3, level: 0, place: "", weapon: null, duel: null };

export default function KageApp() {
  const host = useRef<HTMLDivElement>(null);
  const [mgr, setMgr] = useState<KageManager | null>(null);
  const [ready, setReady] = useState(false);
  const [save, setSave] = useState<SaveData | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<Hud>(EMPTY_HUD);
  const [title, setTitle] = useState<{ key: number; stage: number; name: string; kanji: string; loop: number; label?: string } | null>(null);
  const [over, setOver] = useState<{ stats: OverStats; newBest: boolean; prevBest: number } | null>(null);
  const [done, setDone] = useState<{ stats: CompleteStats; gained: ReturnType<typeof recordLevel>["gained"]; newBest: boolean; best: number } | null>(null);
  const [bossIntro, setBossIntro] = useState<{ key: number; id: BossId; order: number } | null>(null);
  /** level chosen on the map (0 = endless) */
  const [pick, setPick] = useState(0);
  const saveRef = useRef<SaveData | null>(null);
  saveRef.current = save;
  const levelRef = useRef(0);

  useEffect(() => {
    setSave(loadSave());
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
        if (e.type === "ready") setReady(true);
        else if (e.type === "hud") setHud(e.hud);
        else if (e.type === "pause") setPaused(e.paused);
        else if (e.type === "stage") setTitle({ key: performance.now(), stage: e.stage, name: e.name, kanji: e.kanji, loop: e.loop, label: e.label });
        else if (e.type === "boss") setBossIntro({ key: performance.now(), id: e.id, order: e.order });
        else if (e.type === "over") {
          const prev = saveRef.current ?? loadSave();
          if (e.stats.level === 0) {
            const r = recordRun(prev, e.stats);
            setSave(r.save);
            setOver({ stats: e.stats, newBest: r.newBestScore, prevBest: prev.bestScore });
          } else setOver({ stats: e.stats, newBest: false, prevBest: 0 });
          setScreen("over");
        } else if (e.type === "complete") {
          const prev = saveRef.current ?? loadSave();
          const lvl = levelDef(e.stats.level);
          const best = prev.campaign.levelBest[lvl.n] ?? 0;
          const r = recordLevel(prev, lvl.n, e.stats.score, lvl.unlocks);
          setSave(r.save);
          setDone({ stats: e.stats, gained: r.gained, newBest: r.newBest, best });
          setScreen("complete");
        }
      });
      setMgr(m);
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
    setOver(null);
    setDone(null);
    setPaused(false);
    setBossIntro(null);
  }, []);

  /** Begin a run: endless (level 0) or a campaign level, with the chosen weapon. */
  const begin = useCallback(
    (weapon: WeaponId | null, level: number) => {
      if (!mgr) return;
      const s = saveRef.current ?? loadSave();
      const next = { ...s, campaign: { ...s.campaign, equipped: weapon } };
      writeSave(next);
      setSave(next);
      resetRunUi();
      setScreen("play");
      levelRef.current = level;
      if (level === 0) mgr.start(weapon);
      else mgr.startLevel(level, weapon, level > 1 ? levelPalette(levelDef(level - 1)) : undefined);
    },
    [mgr, resetRunUi],
  );

  const play = useCallback(() => {
    const s = saveRef.current ?? loadSave();
    setPick(0);
    // nothing unlocked yet: the journey begins with the katana (knives arrive in the second world)
    if (!s.campaign.unlockedWeapons.length) begin(null, 0);
    else setScreen("arms");
  }, [begin]);

  const openMap = useCallback(() => {
    if (mgr) mgr.home();
    resetRunUi();
    setTitle(null);
    setScreen("map");
  }, [mgr, resetRunUi]);

  const chooseLevel = useCallback((n: number) => {
    const lvl = levelDef(n);
    const s = saveRef.current ?? loadSave();
    // a level that introduces a weapon hands it over before the run
    if (lvl.introduces && !s.campaign.unlockedWeapons.includes(lvl.introduces)) {
      const next = { ...s, campaign: { ...s.campaign, unlockedWeapons: [...s.campaign.unlockedWeapons, lvl.introduces], equipped: lvl.introduces } };
      writeSave(next);
      setSave(next);
    }
    setPick(n);
    setScreen("arms");
  }, []);

  const restart = useCallback(() => {
    if (!mgr) return;
    resetRunUi();
    setScreen("play");
    mgr.restart();
  }, [mgr, resetRunUi]);

  const cont = useCallback(() => {
    if (!mgr) return;
    setOver(null);
    setPaused(false);
    setBossIntro(null);
    setScreen("play");
    mgr.continueJourney();
  }, [mgr]);

  const home = useCallback(() => {
    if (!mgr) return;
    resetRunUi();
    setTitle(null);
    setScreen("home");
    mgr.home();
  }, [mgr, resetRunUi]);

  const nextLevel = useCallback(() => {
    if (!done) return;
    const n = done.stats.level + 1;
    if (!levelDef(n).ready) return;
    chooseLevel(n);
  }, [done, chooseLevel]);

  const updateSettings = useCallback(
    (patch: Partial<SaveData>) => {
      setSave((s) => {
        const next = { ...(s ?? loadSave()), ...patch };
        writeSave(next);
        if (patch.volume !== undefined) mgr?.setVolume(patch.volume);
        if (patch.muted !== undefined) mgr?.setMuted(patch.muted);
        return next;
      });
    },
    [mgr],
  );

  const debugView = typeof window !== "undefined" && /rig=1|bossart=|cast=1/.test(window.location.search);
  const inCampaign = levelRef.current > 0;
  return (
    <div className="fixed inset-0 overflow-hidden bg-ink">
      <div ref={host} className="absolute inset-0" aria-hidden />
      {!ready && (
        <div className="absolute inset-0 grid place-items-center bg-ink">
          <div className="font-brush text-5xl text-paper/70">影</div>
        </div>
      )}
      {ready && screen === "home" && save && !debugView && (
        <HomeOverlay save={save} onPlay={play} onCampaign={openMap} muted={save.muted} onToggleSound={() => updateSettings({ muted: !save.muted })} />
      )}
      {ready && screen === "map" && save && <CampaignMap save={save} onSelect={chooseLevel} onBack={home} />}
      {ready && screen === "arms" && save && <WeaponSelect save={save} level={pick} onBegin={(w) => begin(w, pick)} onBack={() => setScreen(pick ? "map" : "home")} />}
      {ready && screen === "play" && mgr && (
        <>
          <HudOverlay hud={hud} onPause={() => mgr.pause()} />
          <Controls manager={mgr} showHints={!save?.seenTutorial || (save?.runs ?? 0) < 2} weapon={hud.weapon} />
          {paused && save && (
            <PauseOverlay
              volume={save.volume}
              muted={save.muted}
              onVolume={(v) => updateSettings({ volume: v })}
              onMute={() => updateSettings({ muted: !save.muted })}
              onResume={() => mgr.resume()}
              onHome={inCampaign ? openMap : home}
            />
          )}
        </>
      )}
      {title && screen === "play" && <StageTitle key={title.key} stage={title.stage} name={title.name} kanji={title.kanji} loop={title.loop} label={title.label} onDone={() => setTitle(null)} />}
      {bossIntro && screen === "play" && <BossIntro key={bossIntro.key} id={bossIntro.id} order={bossIntro.order} onDone={() => setBossIntro(null)} />}
      {screen === "over" && over && save && (
        <GameOver stats={over.stats} newBest={over.newBest} prevBest={over.prevBest} save={save} onRestart={restart} onContinue={cont} onHome={inCampaign ? openMap : home} homeLabel={inCampaign ? "CAMPAIGN MAP" : "HOME"} />
      )}
      {screen === "complete" && done && save && (
        <LevelComplete
          stats={done.stats}
          gained={done.gained}
          newBest={done.newBest}
          best={done.best}
          onNext={done.stats.level < 15 && levelDef(done.stats.level + 1).ready ? nextLevel : null}
          onReplay={() => begin(save.campaign.equipped, done.stats.level)}
          onMap={openMap}
        />
      )}
    </div>
  );
}
