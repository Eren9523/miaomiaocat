import { describe, expect, it } from "vitest";

import { FlowField, type FlowPathKind } from "@/src/engine/FlowField";

const bounds = { cx: 320, cy: 260, rx: 220, ry: 150 };

describe("pond flow field paths", () => {
  it("samples stable water paths for inlet, main circulation, outlet, and outflow", () => {
    const flow = new FlowField();
    flow.setBounds(bounds);
    flow.inlet.x = bounds.cx - bounds.rx * 0.45;
    flow.inlet.y = bounds.cy - bounds.ry * 0.78;
    flow.outlet.x = bounds.cx + bounds.rx * 0.48;
    flow.outlet.y = bounds.cy + bounds.ry * 0.8;

    const kinds: FlowPathKind[] = ["inlet", "main", "outlet", "outflow"];

    for (const kind of kinds) {
      const sample = flow.samplePath(kind, bounds, 0.5, 0.2, 3);

      expect(Number.isFinite(sample.x)).toBe(true);
      expect(Number.isFinite(sample.y)).toBe(true);
      expect(Number.isFinite(sample.angle)).toBe(true);
      expect(sample.strength).toBeGreaterThan(0);
    }
  });

  it("distinguishes the outlet capture area from the pond center", () => {
    const flow = new FlowField();
    flow.setBounds(bounds);

    expect(flow.isInOutletCapture(flow.outlet, bounds)).toBe(true);
    expect(flow.isInOutletCapture({ x: bounds.cx, y: bounds.cy }, bounds)).toBe(false);
  });

  it("moves the outflow path farther outside the pond than the outlet mouth", () => {
    const flow = new FlowField();
    flow.setBounds(bounds);
    const outlet = flow.samplePath("outlet", bounds, 1, 0, 0);
    const outflow = flow.samplePath("outflow", bounds, 1, 0, 0);
    const outletDistance = Math.hypot(outlet.x - bounds.cx, outlet.y - bounds.cy);
    const outflowDistance = Math.hypot(outflow.x - bounds.cx, outflow.y - bounds.cy);

    expect(outflowDistance).toBeGreaterThan(outletDistance);
  });
});
