"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CausticPondEngine, CausticStats } from "@/src/engine/pond3d/causticVolume/CausticPondEngine";
import styles from "./CausticPond.module.css";
import { CAUSTIC_DEFAULTS } from "@/src/engine/pond3d/causticVolume/CausticTerrain";
import { INTERACTION_DEFAULTS } from "@/src/engine/pond3d/causticVolume/CausticInteractions";

export default function CausticPond() {
  const [attempt, setAttempt] = useState(0);
  return <Session key={attempt} retry={() => setAttempt(value => value + 1)} />;
}

function Session({ retry }: { retry: () => void }) {
  const host = useRef<HTMLDivElement>(null), engine = useRef<CausticPondEngine | null>(null);
  const [ready, setReady] = useState(false), [error, setError] = useState("");
  const [paused, setPaused] = useState(false), [depth, setDepth] = useState<number>(CAUSTIC_DEFAULTS.depth);
  const [sun, setSun] = useState<number>(CAUSTIC_DEFAULTS.sun);
  const [lightStrength, setLightStrength] = useState<number>(INTERACTION_DEFAULTS.lightStrength);
  const [lightSpeed, setLightSpeed] = useState<number>(INTERACTION_DEFAULTS.lightSpeed);
  const [rippleStrength, setRippleStrength] = useState<number>(INTERACTION_DEFAULTS.rippleStrength);
  const [rain, setRain] = useState<number>(INTERACTION_DEFAULTS.rain);
  const [surfaceEnabled, setSurfaceEnabled] = useState(true);
  const [pointerMode, setPointerMode] = useState<"ripple" | "food">("ripple");
  const [caustics, setCaustics] = useState(true), [water, setWater] = useState(true);
  const [stats, setStats] = useState<CausticStats | null>(null);
  const [slowMotion, setSlowMotion] = useState(false), [singleDropMode, setSingleDropMode] = useState(false);
  const [refractionCheck, setRefractionCheck] = useState(false);
  useEffect(() => {
    const parent = host.current; if (!parent) return;
    const mount = document.createElement("div"); mount.className = styles.mount; parent.appendChild(mount);
    const controller = new AbortController(); let instance: CausticPondEngine | null = null;
    const fail = (message: string) => {
      if (controller.signal.aborted) return;
      setError(message); setReady(false); engine.current = null;
    };
    void import("@/src/engine/pond3d/causticVolume/CausticPondEngine").then(async ({ CausticPondEngine }) => {
      if (controller.signal.aborted) return;
      const created = await CausticPondEngine.create(mount, { signal: controller.signal, onError: fail,
        onStats: value => { if (!controller.signal.aborted) setStats(value); } });
      if (controller.signal.aborted) { created.destroy(); return; }
      instance = created; engine.current = created; setReady(true);
    }).catch(error => { if (!controller.signal.aborted) fail(error instanceof Error ? error.message : "水面加载失败。"); });
    return () => { controller.abort(); instance?.destroy(); engine.current = null; mount.remove(); };
  }, []);

  return <main className={styles.page}>
    <header className={styles.header}>
      <Link href="/koi-pond" prefetch={false}>← 锦鲤池</Link>
      <span>喵喵庙 · 水境试验</span>
      <a href="https://github.com/ScottieFox/caustic-volume" target="_blank" rel="noreferrer">水体来源 ↗</a>
    </header>
    <section className={styles.intro}>
      <div><p className={styles.eyebrow}>阳光，落进水里</p><h1>溪光水池</h1></div>
      <p>池底留住阳光，水面回应每一次轻触。<br />点一下、投一把鱼粮，或等一场小雨。</p>
    </section>
    <section className={styles.stage} aria-label="无底图水体试验">
      <div ref={host} className={styles.canvas} />
      {!ready && <div className={styles.overlay} role={error ? "alert" : "status"}>
        <p>{error || "正在形成水面…"}</p>{error && <button onClick={retry}>重新加载</button>}
      </div>}
      <div className={styles.caption}>
        <span>{ready ? paused ? "静止观察" : !surfaceEnabled ? "仅底光流动" : pointerMode === "food" ? "轻触水域投喂" : "轻触水域泛起涟漪" : "加载中"}</span>
        <span>{ready && !paused && stats ? `${Math.round(stats.fps)} 帧/秒` : "浅水 · 石岸"}</span>
      </div>
    </section>
    <section className={styles.toolbar} aria-label="播放与场景">
      <div className={styles.actions}>
        <button className={styles.primary} disabled={!ready} onClick={() => { engine.current?.setPaused(!paused); setPaused(!paused); }}>
          {paused ? "继续水流" : "暂停观察"}
        </button>
        <button disabled={!ready} onClick={() => {
          setDepth(CAUSTIC_DEFAULTS.depth); setSun(CAUSTIC_DEFAULTS.sun);
          setLightStrength(INTERACTION_DEFAULTS.lightStrength); setLightSpeed(INTERACTION_DEFAULTS.lightSpeed);
          setRippleStrength(INTERACTION_DEFAULTS.rippleStrength); setRain(INTERACTION_DEFAULTS.rain);
          setSurfaceEnabled(true); setPointerMode("ripple");
          setSlowMotion(false); setSingleDropMode(false);
          setRefractionCheck(false); engine.current?.setRefractionCheck(false);
          engine.current?.setSlowMotion(false); engine.current?.setInletEnabled(true);
          setStats(previous => previous ? { ...previous, pellets: 0 } : previous);
          setCaustics(true); setWater(true); setPaused(false);
          engine.current?.setDepth(CAUSTIC_DEFAULTS.depth);
          engine.current?.setLightStrength(INTERACTION_DEFAULTS.lightStrength); engine.current?.setLightSpeed(INTERACTION_DEFAULTS.lightSpeed);
          engine.current?.setRippleStrength(INTERACTION_DEFAULTS.rippleStrength); engine.current?.setRain(INTERACTION_DEFAULTS.rain);
          engine.current?.setSurfaceEnabled(true); engine.current?.setPointerMode("ripple"); engine.current?.clearSurface();
          engine.current?.setSunDirection(CAUSTIC_DEFAULTS.sun); engine.current?.setCaustics(true);
          engine.current?.setWater(true); engine.current?.setPaused(false);
        }}>恢复推荐</button>
        <button disabled={!ready} aria-pressed={singleDropMode} onClick={() => {
          setLightSpeed(0); setRain(0); setSurfaceEnabled(true); setPointerMode("ripple");
          setCaustics(true); setWater(true); setSingleDropMode(true);
          engine.current?.setLightSpeed(0); engine.current?.setRain(0); engine.current?.setInletEnabled(false);
          engine.current?.setSurfaceEnabled(true); engine.current?.setPointerMode("ripple");
          engine.current?.setCaustics(true); engine.current?.setWater(true); engine.current?.singleDrop();
          setStats(previous => previous ? { ...previous, pellets: 0 } : previous);
        }}>单滴检查</button>
        <button disabled={!ready} aria-pressed={slowMotion} onClick={() => {
          setSlowMotion(!slowMotion); engine.current?.setSlowMotion(!slowMotion);
        }}>慢放 ¼×</button>
        <button disabled={!ready || !paused} onClick={() => engine.current?.stepFrame()}>步进 1/60 秒</button>
        <label className={styles.toggle}><input type="checkbox" checked={refractionCheck} disabled={!ready} onChange={event => {
          setRefractionCheck(event.target.checked); engine.current?.setRefractionCheck(event.target.checked);
        }} />折射检查网格</label>
      </div>
      <span className={styles.hint}>{singleDropMode ? "单滴检查：已停自动入水；可慢放、暂停、步进。恢复推荐退出。" : "底光与水面分开调节"} · 鱼粮 {stats?.pellets ?? 0} 粒</span>
    </section>
    <div className={styles.controlGrid}>
    <section className={styles.controls} aria-label="池底阳光设置">
      <div className={styles.panelHeading}><div><h2>池底 · 阳光</h2><p>保留细碎光纹，不依赖大风或落水。</p></div>
        <label className={styles.toggle}><input type="checkbox" checked={caustics} disabled={!ready} onChange={event => {
          setCaustics(event.target.checked); engine.current?.setCaustics(event.target.checked);
        }} />池底光纹</label>
      </div>
      <label className={styles.slider}>光纹强度 <span>{Math.round(lightStrength * 100)}%</span>
        <input aria-label="光纹强度" type="range" min="0" max="1" step="0.05" value={lightStrength} disabled={!ready}
          onChange={event => { const value = Number(event.target.value); setLightStrength(value); engine.current?.setLightStrength(value); }} />
      </label>
      <label className={styles.slider}>光纹流速 <span>{lightSpeed.toFixed(1)}×</span>
        <input aria-label="光纹流速" type="range" min="0" max="1.5" step="0.1" value={lightSpeed} disabled={!ready}
          onChange={event => { const value = Number(event.target.value); setLightSpeed(value); engine.current?.setLightSpeed(value); }} />
      </label>
      <label className={styles.slider}>最深处 <span>{Math.round(depth * 100)} cm</span>
        <input aria-label="水深" type="range" min="0.18" max="0.8" step="0.01" value={depth} disabled={!ready}
          onChange={event => { const value = Number(event.target.value); setDepth(value); engine.current?.setDepth(value); }} />
      </label>
      <label className={styles.slider}>日光方向 <span>{sun}°</span>
        <input aria-label="日光方向" type="range" min="0" max="360" step="5" value={sun} disabled={!ready}
          onChange={event => { const value = Number(event.target.value); setSun(value); engine.current?.setSunDirection(value); }} />
      </label>
    </section>
    <section className={styles.controls} aria-label="水面扰动设置">
      <div className={styles.panelHeading}><div><h2>水面 · 涟漪</h2><p>点击、鱼粮和雨滴各自落水、扩散。</p></div>
        <label className={styles.toggle}><input type="checkbox" checked={surfaceEnabled} disabled={!ready} onChange={event => {
          setSurfaceEnabled(event.target.checked); engine.current?.setSurfaceEnabled(event.target.checked);
          if (!event.target.checked) setStats(previous => previous ? { ...previous, pellets: 0 } : previous);
        }} />水面扰动</label>
      </div>
      <label className={styles.slider}>涟漪幅度 <span>{rippleStrength.toFixed(1)}×</span>
        <input aria-label="涟漪幅度" type="range" min="0" max="1.8" step="0.1" value={rippleStrength} disabled={!ready || !surfaceEnabled}
          onChange={event => { const value = Number(event.target.value); setRippleStrength(value); engine.current?.setRippleStrength(value); }} />
      </label>
      <label className={styles.slider}>雨量 <span>{rain === 0 ? "晴天" : rain <= 0.4 ? "小雨" : "阵雨"}</span>
        <input aria-label="雨量" type="range" min="0" max="1" step="0.1" value={rain} disabled={!ready || !surfaceEnabled}
          onChange={event => { const value = Number(event.target.value); setRain(value); engine.current?.setRain(value); }} />
      </label>
      <div className={styles.interactionActions}>
        <div className={styles.actions} role="group" aria-label="点击水面的动作">
          <button aria-pressed={pointerMode === "ripple"} disabled={!ready || !surfaceEnabled} onClick={() => {
            setPointerMode("ripple"); engine.current?.setPointerMode("ripple");
          }}>点击涟漪</button>
          <button aria-pressed={pointerMode === "food"} disabled={!ready || !surfaceEnabled} onClick={() => {
            setPointerMode("food"); engine.current?.setPointerMode("food");
          }}>点击投喂</button>
        </div>
        <div className={styles.actions}>
          <button disabled={!ready || paused || !surfaceEnabled} onClick={() => engine.current?.disturb()}>落一滴水</button>
          <button disabled={!ready || paused || !surfaceEnabled} onClick={() => engine.current?.feed()}>投一把鱼粮</button>
          <button disabled={!ready} onClick={() => {
            engine.current?.clearSurface(); setStats(previous => previous ? { ...previous, pellets: 0 } : previous);
          }}>清除涟漪</button>
        </div>
      </div>
      <div className={styles.switches}>
        <label><input type="checkbox" checked={water} disabled={!ready} onChange={event => {
          setWater(event.target.checked); engine.current?.setWater(event.target.checked);
        }} />显示水面</label>
      </div>
      <p className={styles.panelNote}>关闭扰动不关闭底光；清除会移除鱼粮，雨滴在雨量归零后停止。</p>
    </section>
    </div>
    <footer className={styles.footer}>
      <p>同一池形，浅滩缓缓过渡到深水。此处可试投喂落水；鱼与荷叶仍在原锦鲤池中。</p>
      <Link href="/koi-pond" prefetch={false}>回到锦鲤与愿叶 →</Link>
    </footer>
  </main>;
}
