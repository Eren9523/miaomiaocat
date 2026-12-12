import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ clear: vi.fn(), destroy: vi.fn(), create: vi.fn() }));
vi.mock("pixi.js/unsafe-eval", () => ({}));
vi.mock("pixi.js", () => ({ BigPool: { clear: mocks.clear } }));
vi.mock("@/src/engine/accepted-h/KoiPondEngine", () => ({ KoiPondEngine: { create: mocks.create } }));

import { KoiPondEngine } from "@/src/engine/accepted-h-bootstrap";

describe("H host lifecycle", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.create.mockResolvedValue({ destroy: mocks.destroy });
  });

  it("does not clear render pools during initialization or change rendering options", async () => {
    const options = { container: {} as HTMLElement, onFeedRequest: vi.fn(), onWishLeafClick: vi.fn() };
    await KoiPondEngine.create(options);
    expect(mocks.create).toHaveBeenCalledWith(options);
    expect(mocks.clear).not.toHaveBeenCalled();
  });

  it("releases pooled mask effects after teardown exactly once", async () => {
    const engine = await KoiPondEngine.create({ container: {} as HTMLElement, onFeedRequest: vi.fn(), onWishLeafClick: vi.fn() });
    engine.destroy();
    engine.destroy();
    expect(mocks.destroy).toHaveBeenCalledTimes(1);
    expect(mocks.clear).toHaveBeenCalledTimes(1);
    expect(mocks.destroy.mock.invocationCallOrder[0]).toBeLessThan(mocks.clear.mock.invocationCallOrder[0]);
  });
});
