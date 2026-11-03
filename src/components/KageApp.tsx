"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Hud, KageEvent, KageManager, OverStats } from "@/game/KageManager";
import { loadSave, recordRun, writeSave, type SaveData } from "@/lib/save";
import HomeOverlay from "./HomeOverlay";
import HudOverlay from "./HudOverlay";
import Controls from "./Controls";
import StageTitle from "./StageTitle";
import PauseOverlay from "./PauseOverlay";
import GameOver from "./GameOver";

type Screen = "home" | "play" | "over";

export default function KageApp() {
  const host = useRef<HTMLDivElement>(null);
  const [mgr, setMgr] = useState<KageManager | null>(null);
  const [ready, setReady] = useState(false);
  const [save, setSave] = useState<SaveData | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<Hud>({ score: 0, distance: 0, combo: 0, multiplier: 1, kills: 0, stage: 0, sprinting: false, lives: 3, knives: 0, canThrow: false });
  const [title, setTitle] = useState<{ key: number; stage: number; name: string; kanji: string; loop: number } | null>(null);
  const [over, setOver] = useState<{ stats: OverStats; newBest: boolean; prevBest: number } | null>(null);
  const saveRef = useRef<SaveData | null>(null);
  saveRef.current = save;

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
        else if (e.type === "stage") setTitle({ key: performance.now(), stage: e.stage, name: e.name, kanji: e.kanji, loop: e.loop });
        else if (e.type === "over") {
          const prev = saveRef.current ?? loadSave();
          const r = recordRun(prev, e.stats);
          setSave(r.save);
          setOver({ stats: e.stats, newBest: r.newBestScore, prevBest: prev.bestScore });
          setScreen("over");
        }
      });
      setMgr(m);
      const q = new URLSearchParams(window.location.search);
      if (q.get("demo") === "1") {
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

  const play = useCallback(() => {
    if (!mgr) return;
    setHud({ score: 0, distance: 0, combo: 0, multiplier: 1, kills: 0, stage: 0, sprinting: false, lives: 3, knives: 0, canThrow: false });
    setOver(null);
    setScreen("play");
    mgr.start();
  }, [mgr]);

  const restart = useCallback(() => {
    if (!mgr) return;
    setHud({ score: 0, distance: 0, combo: 0, multiplier: 1, kills: 0, stage: 0, sprinting: false, lives: 3, knives: 0, canThrow: false });
    setOver(null);
    setPaused(false);
    setScreen("play");
    mgr.restart();
  }, [mgr]);

  const cont = useCallback(() => {
    if (!mgr) return;
    setOver(null);
    setPaused(false);
    setScreen("play");
    mgr.continueJourney();
  }, [mgr]);

  const home = useCallback(() => {
    if (!mgr) return;
    setOver(null);
    setPaused(false);
    setTitle(null);
    setScreen("home");
    mgr.home();
  }, [mgr]);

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

  return (
    <div className="fixed inset-0 overflow-hidden bg-ink">
      <div ref={host} className="absolute inset-0" aria-hidden />
      {!ready && (
        <div className="absolute inset-0 grid place-items-center bg-ink">
          <div className="font-brush text-5xl text-paper/70">影</div>
        </div>
      )}
      {ready && screen === "home" && save && !(typeof window !== "undefined" && window.location.search.includes("rig=1")) && (
        <HomeOverlay save={save} onPlay={play} muted={save.muted} onToggleSound={() => updateSettings({ muted: !save.muted })} />
      )}
      {ready && screen === "play" && mgr && (
        <>
          <HudOverlay hud={hud} onPause={() => mgr.pause()} />
          <Controls manager={mgr} showHints={!save?.seenTutorial || (save?.runs ?? 0) < 2} canThrow={hud.canThrow} knives={hud.knives} />
          {paused && save && (
            <PauseOverlay
              volume={save.volume}
              muted={save.muted}
              onVolume={(v) => updateSettings({ volume: v })}
              onMute={() => updateSettings({ muted: !save.muted })}
              onResume={() => mgr.resume()}
              onHome={home}
            />
          )}
        </>
      )}
      {title && screen === "play" && <StageTitle key={title.key} stage={title.stage} name={title.name} kanji={title.kanji} loop={title.loop} onDone={() => setTitle(null)} />}
      {screen === "over" && over && save && <GameOver stats={over.stats} newBest={over.newBest} prevBest={over.prevBest} save={save} onRestart={restart} onContinue={cont} onHome={home} />}
    </div>
  );
}
