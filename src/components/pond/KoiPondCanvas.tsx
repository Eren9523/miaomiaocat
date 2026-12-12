"use client";

import { GardenArt } from "./GardenArt";
import type { TimeOfDay } from "@/src/engine/courtyard/light";
import { useCallback, useEffect, useRef, useState } from "react";

import type { KoiPondEngine as FrozenHEngine } from "@/src/engine/accepted-h/KoiPondEngine";
import type { Point } from "@/src/engine/accepted-h/fishBehavior";
import { usePondStore } from "@/src/stores/usePondStore";
import { useWishStore, type PondWish } from "@/src/stores/useWishStore";
import { WishLeafModal } from "@/src/components/wish/WishLeafModal";
import { isLocalLotusReview } from "@/src/engine/h-lotus/lotusReviewMode";

type KoiPondCanvasProps = {
  className?: string;
  onClassic?: (classic: boolean) => void;
  onStatusChange?: (status: "loading" | "ready" | "error") => void;
};

type KoiPondEngineInstance = Pick<
  FrozenHEngine,
  "feedAt" | "destroy" | "setWishes" | "resumeWishLeaves" | "getDefaultFeedPoint"
> & {
  setTime?: (time: TimeOfDay) => void;
  setOblique?: (on: boolean) => void;
  setGarden?: (view: "a" | "b") => void;
};
type GardenView = "a" | "b" | "classic";

const LOADING_TEXT = "\u9526\u9ca4\u6c60\u6b63\u5728\u94fa\u5f00\u6c34\u9762...";
const MIN_CANVAS_WIDTH = 220;
const MIN_CANVAS_HEIGHT = 160;

function hasUsableSize(host: HTMLElement) {
  const rect = host.getBoundingClientRect();
  return rect.width >= MIN_CANVAS_WIDTH && rect.height >= MIN_CANVAS_HEIGHT;
}

function primeCanvasHostSize(host: HTMLElement) {
  const rect = host.getBoundingClientRect();

  if (rect.height < MIN_CANVAS_HEIGHT) {
    host.style.minHeight = `${MIN_CANVAS_HEIGHT}px`;
  }
}

function waitForUsableSize(host: HTMLElement) {
  primeCanvasHostSize(host);

  if (hasUsableSize(host)) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    let finished = false;
    let frame = 0;

    const finish = () => {
      if (finished) {
        return;
      }

      finished = true;
      window.clearTimeout(timeout);
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      resolve();
    };

    const check = () => {
      if (hasUsableSize(host)) {
        finish();
        return;
      }

      frame = window.requestAnimationFrame(check);
    };

    const observer = new ResizeObserver(check);
    const timeout = window.setTimeout(finish, 1500);
    observer.observe(host);
    check();
  });
}

function supportsWebGL() {
  const canvas = document.createElement("canvas");
  return Boolean(
    canvas.getContext("webgl2") || canvas.getContext("webgl") || canvas.getContext("experimental-webgl"),
  );
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string) {
  let timeoutId = 0;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = window.setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => {
    window.clearTimeout(timeoutId);
  });
}

export function KoiPondCanvas({ className = "", onStatusChange, onClassic }: KoiPondCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KoiPondEngineInstance | null>(null);
  const [garden, setGarden] = useState<GardenView>("classic");
  const [time, setTime] = useState<TimeOfDay>("dusk");
  const [oblique, setOblique] = useState(false);
  const [ready, setReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [selectedWishId, setSelectedWishId] = useState<string | null>(null);
  const wishes = useWishStore((state) => state.wishes);
  const blessWish = useWishStore((state) => state.blessWish);
  const feedRequest = usePondStore((state) => state.feedRequest);
  const handledFeedRequestId = usePondStore((state) => state.handledFeedRequestId);
  const markFeedHandled = usePondStore((state) => state.markFeedHandled);
  const requestFeedAt = usePondStore((state) => state.requestFeedAt);
  const selectedWish = selectedWishId ? (wishes.find((wish) => wish.id === selectedWishId) ?? null) : null;

  useEffect(() => {
    onStatusChange?.(ready ? "ready" : engineError ? "error" : "loading");
  }, [ready, engineError, onStatusChange]);

  const performFeed = useCallback((point?: Point) => {
    const pond = usePondStore.getState();
    const engine = engineRef.current;

    if (!engine) {
      return;
    }

    if (isLocalLotusReview(window.location) || pond.consumeFood()) {
      engine.feedAt(point);
    } else {
      pond.showBuyPrompt();
    }
  }, []);

  const closeWishModal = useCallback(() => {
    engineRef.current?.resumeWishLeaves();
    setSelectedWishId(null);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    let disposed = false;

    if (!container) {
      return;
    }

    async function mountEngine(host: HTMLElement) {
      let pendingEngine: Promise<KoiPondEngineInstance> | null = null;

      try {
        setReady(false);
        setEngineError(null);
        performance.clearMarks("koi-pond-ready");
        await waitForUsableSize(host);
        primeCanvasHostSize(host);

        if (disposed) {
          return;
        }

        if (!supportsWebGL()) {
          throw new Error(
            "\u5f53\u524d\u8bbe\u5907\u6216\u6d4f\u89c8\u5668\u672a\u5f00\u542f WebGL\uff0c\u9526\u9ca4\u6c60\u6682\u65f6\u65e0\u6cd5\u6e32\u67d3",
          );
        }

        // Keep Pixi and the pond simulation out of route prefetches. The page
        // shell and its loading state stay instant, while the heavy engine is
        // downloaded only after a visitor actually opens the pond.
        const options = {
          container: host,
          onFeedRequest: performFeed,
          onWishLeafClick: (wish: PondWish) => {
            if (isLocalLotusReview(window.location)) {
              engineRef.current?.resumeWishLeaves();
              return;
            }
            setSelectedWishId(wish.id);
          },
        };
        const query = new URLSearchParams(window.location.search);
        const view = query.get("shore");
        const original =
          view === "classic" ||
          query.get("base") === "b" ||
          query.get("lotus") === "original" ||
          query.get("lotusBed") === "baked" ||
          isLocalLotusReview(window.location);
        const chosen = view === "b" ? "b" : "a";
        const init = async (): Promise<KoiPondEngineInstance> => {
          if (!original) {
            try {
              const { createCourtyard } = await import("@/src/engine/courtyard/Courtyard");
              if (disposed) throw new Error("Pond unmounted");
              return await createCourtyard(options, chosen);
            } catch (e) {
              if (disposed) throw e;
              console.warn("三维场景加载失败，已切回原池", e);
            }
          }
          const { KoiPondEngine } = await import("@/src/engine/accepted-h-bootstrap");
          if (disposed) throw new Error("Pond unmounted");
          return KoiPondEngine.create(options);
        };
        pendingEngine = init();
        const engine = await withTimeout(
          pendingEngine,
          25000,
          "锦鲤池加载超过 25 秒，请检查网络连接后重试。",
        );

        if (disposed) {
          engine.destroy();
          return;
        }

        setGarden(engine.setOblique ? chosen : "classic");
        onClassic?.(!engine.setOblique);
        const key = query.get("light");
        setTime(key === "day" || key === "night" ? key : "dusk");
        setOblique(Boolean(engine.setOblique));
        engineRef.current = engine;
        engine.setWishes(useWishStore.getState().wishes);
        performance.mark("koi-pond-ready");
        setReady(true);
      } catch (error) {
        pendingEngine?.then((engine) => engine.destroy()).catch(() => undefined);
        if (disposed) return;
        const message =
          error instanceof Error
            ? error.message
            : "\u9526\u9ca4\u6c60\u52a0\u8f7d\u5931\u8d25\uff0c\u8bf7\u5237\u65b0\u91cd\u8bd5";
        console.error("Failed to mount koi pond canvas", error);
        if (!disposed) {
          setReady(false);
          setEngineError(message);
        }
      }
    }

    mountEngine(container);

    return () => {
      disposed = true;
      setReady(false);
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, [performFeed, retryKey, onClassic]);

  useEffect(() => {
    engineRef.current?.setWishes(wishes);
  }, [wishes, ready]);

  useEffect(() => {
    const engine = engineRef.current;

    if (!engine || feedRequest.id === 0 || feedRequest.id === handledFeedRequestId) {
      return;
    }

    markFeedHandled(feedRequest.id);
    performFeed(
      typeof feedRequest.x === "number" && typeof feedRequest.y === "number"
        ? { x: feedRequest.x, y: feedRequest.y }
        : engine.getDefaultFeedPoint(),
    );
  }, [feedRequest, handledFeedRequestId, markFeedHandled, performFeed, ready]);

  return (
    <div data-sun={time} className={`relative ${className}`}>
      <div
        ref={containerRef}
        data-koi-ready={ready ? "true" : "false"}
        data-pond-version="H"
        data-pond-view={garden}
        className="aspect-[4/3] w-full cursor-pointer overflow-hidden"
      />
      {ready && (
        <div
          className="pond-views flex flex-wrap items-center justify-center gap-1 py-2 text-xs font-bold text-[#52655b]"
          role="group"
          aria-label="池景与视角"
        >
          {garden !== "classic" && (
            <div className="pond-times" role="group" aria-label="光景">
              {(["day", "dusk", "night"] as const).map((k) => {
                const label = { day: "晴昼", dusk: "落霞", night: "星夜" }[k];
                return (
                  <button
                    key={k}
                    type="button"
                    aria-label={label}
                    title={label}
                    aria-pressed={time === k}
                    onClick={() => {
                      setTime(k);
                      engineRef.current?.setTime?.(k);
                      const url = new URL(window.location.href);
                      url.searchParams.set("light", k);
                      window.history.replaceState(window.history.state, "", url);
                    }}
                  >
                    <GardenArt name={k} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="pond-scenes flex">
            {(["a", "b", "classic"] as const).map((key) => (
              <button
                type="button"
                key={key}
                aria-pressed={garden === key}
                aria-label={{ a: "A 竹影", b: "B 花窗", classic: "原池" }[key]}
                className="min-h-10 rounded-full px-3 aria-pressed:bg-[#416558] aria-pressed:text-[#fffbeb] hover:underline"
                onClick={() => {
                  if (garden === key) return;
                  const url = new URL(window.location.href);
                  for (const k of ["lotus", "lotusBed", "lotusDebug", "base"]) url.searchParams.delete(k);
                  url.searchParams.set("shore", key);
                  window.history.replaceState(window.history.state, "", url);
                  if (key !== "classic" && engineRef.current?.setGarden) {
                    const swap = () => {
                      engineRef.current?.setGarden?.(key);
                      setGarden(key);
                    };
                    if (
                      document.startViewTransition &&
                      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
                    ) {
                      document.startViewTransition(swap);
                    } else swap();
                  } else {
                    if (garden === "classic") window.scrollTo({ top: 0, behavior: "instant" });
                    setRetryKey((k) => k + 1);
                  }
                }}
              >
                {garden !== "classic" && <GardenArt name={key} />}
                <span>
                  {garden === "classic"
                    ? { a: "A 竹影", b: "B 花窗", classic: "原池" }[key]
                    : { a: "竹影", b: "花窗", classic: "原池" }[key]}
                </span>
              </button>
            ))}
          </div>
          {garden !== "classic" && (
            <button
              type="button"
              aria-pressed={oblique}
              className="pond-angle min-h-10 px-2 text-[#935035] hover:underline"
              onClick={() => {
                engineRef.current?.setOblique?.(!oblique);
                setOblique(!oblique);
              }}
            >
              <GardenArt name={oblique ? "top" : "low"} />
              <span>{oblique ? "俯看全池" : "回到池边"}</span>
            </button>
          )}
        </div>
      )}
      {!ready && engineError ? (
        <div
          className="absolute inset-0 z-10 grid place-items-center bg-white/82 px-5 text-center backdrop-blur-sm"
          role="alert"
        >
          <div className="max-w-md rounded-2xl border border-[#e7b0a0] bg-white/95 p-5 text-left shadow-[0_18px_55px_rgba(111,75,50,0.16)]">
            <p className="text-sm font-black text-[#9b3426]">锦鲤池初始化失败</p>
            <p className="mt-3 break-words text-xs font-bold leading-6 text-[#704638]">{engineError}</p>
            <p className="mt-3 break-all text-[11px] font-semibold leading-5 text-[#9a7b64]">
              当前访问源：{typeof window === "undefined" ? "" : window.location.origin}
            </p>
            <button
              className="mt-4 rounded-full bg-[#8c4b24] px-4 py-2 text-xs font-black text-white shadow-[0_10px_24px_rgba(140,75,36,0.22)]"
              onClick={() => setRetryKey((value) => value + 1)}
              type="button"
            >
              重新加载锦鲤池
            </button>
          </div>
        </div>
      ) : null}
      {!ready && !engineError ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm font-bold tracking-wide text-[#a98b63]">
          <div className="pond-loading">
            <GardenArt name="classic" />
            <span>{LOADING_TEXT}</span>
          </div>
        </div>
      ) : null}
      {selectedWish ? (
        <WishLeafModal
          wish={selectedWish}
          onBless={() => blessWish(selectedWish.id)}
          onClose={closeWishModal}
          onFeed={() => {
            requestFeedAt({ reason: "blessing" });
            closeWishModal();
          }}
        />
      ) : null}
    </div>
  );
}
