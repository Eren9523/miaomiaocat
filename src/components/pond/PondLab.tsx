"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ThreePondEngine } from "@/src/engine/pond3d/ThreePondEngine";
import styles from "./PondLab.module.css";

type Stats = { fps: number; frameMs: number; drawCalls: number; triangles: number };
type Quality = "high" | "low";
type Inspection = "beauty" | "normals";
type Status = "loading" | "ready" | "error";

export default function PondLab() {
  const [attempt, setAttempt] = useState(0);
  return <PondSession key={attempt} onRetry={() => setAttempt((value) => value + 1)} />;
}

function PondSession({ onRetry }: { onRetry: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<ThreePondEngine | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState("");
  const [paused, setPaused] = useState(true);
  const [flow, setFlow] = useState(true);
  const [quality, setQuality] = useState<Quality>("high");
  const [inspection, setInspection] = useState<Inspection>("beauty");
  const [stats, setStats] = useState<Stats | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const ready = status === "ready";

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    // Each attempt owns its DOM node, including an instance resolving after cleanup.
    const mount = document.createElement("div");
    mount.className = styles.engineMount;
    parent.appendChild(mount);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const controller = new AbortController();
    let cancelled = false;
    let failed = false;
    let instance: ThreePondEngine | null = null;
    let lastStatsAt = -Infinity;

    const fail = (message: string) => {
      if (cancelled || failed) return;
      failed = true;
      engine.current = null;
      instance?.destroy();
      setError(message || "渲染器未能启动，请重试或返回原池塘。");
      setStatus("error");
    };
    const onMotionChange = () => {
      if (cancelled) return;
      setReducedMotion(motion.matches);
      if (motion.matches) {
        instance?.setPaused(true);
        setPaused(true);
      }
    };
    motion.addEventListener("change", onMotionChange);

    async function initialise() {
      try {
        // Keep Three.js outside the existing pond route and the server render.
        const { ThreePondEngine } = await import("@/src/engine/pond3d/ThreePondEngine");
        if (cancelled) return;
        const created = await ThreePondEngine.create(mount, {
          signal: controller.signal,
          onError: fail,
          onStats: (sample) => {
            if (cancelled || failed || !Object.values(sample).every(Number.isFinite)) return;
            const now = performance.now();
            if (now - lastStatsAt < 750) return;
            lastStatsAt = now;
            setStats({ ...sample });
          },
        });
        if (cancelled || failed) {
          created.destroy();
          return;
        }
        instance = created;
        const initialQuality = window.matchMedia("(max-width: 767px)").matches ? "low" : "high";
        created.setPaused(motion.matches);
        created.setQuality(initialQuality);
        created.setFlow(true);
        created.setInspection("beauty");
        if (failed) {
          created.destroy();
          instance = null;
          return;
        }
        engine.current = created;
        setReducedMotion(motion.matches);
        setPaused(motion.matches);
        setQuality(initialQuality);
        setStatus("ready");
      } catch (reason) {
        fail(reason instanceof Error ? reason.message : "水境暂时无法加载。");
      }
    }
    void initialise();
    return () => {
      cancelled = true;
      controller.abort();
      motion.removeEventListener("change", onMotionChange);
      engine.current = null;
      instance?.destroy();
      mount.remove();
    };
  }, []);

  function togglePaused() {
    const next = !paused;
    engine.current?.setPaused(next);
    setPaused(next);
    setStats(null);
  }

  return (
    <main className={styles.lab}>
      <header className={styles.header}>
        <p className={styles.brand}>喵喵庙 <span aria-hidden="true">/</span> 水境实验</p>
        <Link className={styles.backLink} href="/koi-pond" prefetch={false}>返回原池塘 <span aria-hidden="true">↗</span></Link>
      </header>

      <div className={styles.layout}>
        <section className={styles.scene} aria-label="交互池塘" aria-describedby="pond-instructions">
          <div ref={host} className={styles.canvasHost} aria-label="池塘画布，亦可使用右侧按钮触发涟漪与投喂" />
          {status !== "ready" && (
            <div className={styles.fallback}>
              <span className={styles.waterMark} aria-hidden="true">水</span>
              <h2>{status === "error" ? "水境暂未展开" : "正在铺开一池水色"}</h2>
              <p role={status === "error" ? "alert" : "status"}>
                {status === "error" ? "未能启动池塘渲染。可以重新加载，或回到原来的池塘。" : "首次进入需要加载独立渲染器，请稍候。"}
              </p>
              {status === "error" && <details className={styles.errorDetails}><summary>查看错误信息</summary><p>{error}</p></details>}
              <div className={styles.fallbackActions}>
                <button type="button" onClick={onRetry}>{status === "error" ? "重新加载" : "重新尝试"}</button>
                <Link href="/koi-pond" prefetch={false}>返回原池塘</Link>
              </div>
            </div>
          )}
          <div className={styles.sceneCaption}>
            <span>浅水 · 游鱼 · 浮叶</span>
            <span role="status">{ready ? (paused ? "已暂停" : "水境运行中") : status === "error" ? "加载未完成" : "加载中"}</span>
          </div>
        </section>

        <aside className={styles.panel} aria-labelledby="pond-title">
          <div className={styles.introduction}>
            <p className={styles.eyebrow}>留一点时间，给水面。</p>
            <h1 id="pond-title">一池清欢</h1>
            <p className={styles.description}>看游鱼穿过叶下，<br />等一圈涟漪慢慢散开。</p>
          </div>

          <fieldset className={styles.controls} disabled={!ready}>
            <legend>与水相遇</legend>
            <button className={styles.primaryButton} type="button" onClick={togglePaused} aria-pressed={paused}>
              <span>{paused ? "继续水境" : "暂停片刻"}</span><span aria-hidden="true">{paused ? "▷" : "Ⅱ"}</span>
            </button>
            <div className={styles.actionPair}>
              <button type="button" disabled={paused} onClick={() => engine.current?.disturbCenter()}>一圈涟漪</button>
              <button type="button" disabled={paused} onClick={() => engine.current?.feed()}>试投鱼粮</button>
            </div>
            <p id="pond-instructions" className={styles.hint}>{paused ? "继续水境后，可轻触水面或试投鱼粮。" : "轻触水面，也能唤起涟漪。"}</p>

            <div className={styles.settingRow}>
              <span id="pond-flow-label">入水 / 出水</span>
              <button type="button" className={styles.flowToggle} role="switch" aria-checked={flow} aria-labelledby="pond-flow-label" onClick={() => { engine.current?.setFlow(!flow); setFlow(!flow); }}>
                <span>{flow ? "开启" : "关闭"}</span><span className={styles.switchTrack} aria-hidden="true"><span /></span>
              </button>
            </div>
            <div className={styles.settingRow}>
              <label htmlFor="pond-quality">渲染精度</label>
              <select id="pond-quality" value={quality} onChange={(event) => { const next = event.target.value as Quality; engine.current?.setQuality(next); setQuality(next); setStats(null); }}>
                <option value="high">细腻 · 高</option><option value="low">轻盈 · 低</option>
              </select>
            </div>
            <div className={styles.settingRow}>
              <label htmlFor="pond-inspection">观察模式</label>
              <select id="pond-inspection" value={inspection} onChange={(event) => { const next = event.target.value as Inspection; engine.current?.setInspection(next); setInspection(next); }}>
                <option value="beauty">水境</option><option value="normals">水面法线</option>
              </select>
            </div>
          </fieldset>

          <section className={styles.telemetry} aria-label="渲染器实测性能">
            <div className={styles.statsHeading}><h2>此刻的水境</h2><span>{!ready ? "等待渲染器" : paused ? "暂停采样" : stats ? "实时采样" : "等待采样"}</span></div>
            <dl className={styles.stats}>
              <div><dt>帧率 · FPS</dt><dd>{ready && !paused && stats ? stats.fps.toFixed(0) : "—"}</dd></div>
              <div><dt>帧间隔 P95 · ms</dt><dd>{ready && !paused && stats ? stats.frameMs.toFixed(1) : "—"}</dd></div>
              <div><dt>绘制调用</dt><dd>{ready && !paused && stats ? stats.drawCalls.toLocaleString("zh-CN") : "—"}</dd></div>
              <div><dt>三角面</dt><dd>{ready && !paused && stats ? stats.triangles.toLocaleString("zh-CN") : "—"}</dd></div>
            </dl>
          </section>

          <footer className={styles.note}>
            <p>独立视觉原型 · 非正式产品</p>
            <p>试投不消耗账号鱼粮，也不写入养鱼进度。</p>
            {reducedMotion && <p>已遵循系统减少动态效果偏好，默认暂停；可自行继续。</p>}
          </footer>
        </aside>
      </div>
      <noscript><p className={styles.noScript}>水境实验需要 JavaScript。你仍可通过上方链接返回原池塘。</p></noscript>
    </main>
  );
}
