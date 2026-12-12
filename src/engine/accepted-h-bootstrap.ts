import "pixi.js/unsafe-eval";

import { BigPool } from "pixi.js";

import { KoiPondEngine as FrozenH } from "./accepted-h/KoiPondEngine";

export const KoiPondEngine = {
  async create(options: Parameters<typeof FrozenH.create>[0]) {
    const original = typeof window === "undefined" || new URLSearchParams(window.location.search).get("lotus") === "original";
    const runtime = original ? FrozenH : (await import("./h-lotus/KoiPondEngine")).KoiPondEngine;
    const engine = await runtime.create(options);
    const destroy = engine.destroy.bind(engine);
    let released = false;

    engine.destroy = () => {
      if (released) return;
      released = true;
      try {
        destroy();
      } finally {
        BigPool.clear();
      }
    };

    return engine;
  },
};
