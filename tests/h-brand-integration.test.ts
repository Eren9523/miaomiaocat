import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import manifest from "@/app/manifest";
import { GARDEN_NAVIGATION, isGardenRouteActive } from "@/lib/garden-navigation";
import provenance from "@/src/engine/accepted-h/provenance.json";

const root = process.cwd();

describe("accepted H and garden brand", () => {
  it("keeps every installed H renderer file at its recorded digest", () => {
    expect(provenance.variant).toBe("H");
    expect(provenance.files).toHaveLength(28);
    for (const entry of provenance.files) {
      const source = readFileSync(path.join(root, "src/engine/accepted-h", entry.file));
      expect(createHash("sha256").update(source).digest("hex"), entry.file).toBe(entry.installedSha256);
      expect(source.toString()).not.toContain("/assets/koi-pond/");
    }
  });

  it("mounts only the accepted renderer from the public pond route", () => {
    const source = readFileSync(path.join(root, "src/components/pond/KoiPondCanvas.tsx"), "utf8");
    expect(source).toContain('import("@/src/engine/accepted-h-bootstrap")');
    expect(source).toContain('data-pond-version="H"');
    expect(source).not.toContain('import("@/src/engine/KoiPondEngine")');
    const bootstrap = readFileSync(path.join(root, "src/engine/accepted-h-bootstrap.ts"), "utf8");
    expect(bootstrap).toContain('import "pixi.js/unsafe-eval";');
    expect(bootstrap).toContain('import { KoiPondEngine as FrozenH } from "./accepted-h/KoiPondEngine";');
  });

  it("uses a single complete icon family for the four navigation destinations", () => {
    expect(GARDEN_NAVIGATION.map((item) => item.icon)).toEqual(["home", "write", "pond", "wish"]);
    for (const item of GARDEN_NAVIGATION) {
      const bytes = readFileSync(path.join(root, `public/assets/brand/garden-v1/${item.icon}.webp`));
      expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
      expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
      expect(bytes.length).toBeLessThan(30000);
    }
  });

  it.each([
    ["/", "/"], ["/generate", "/generate"], ["/result/mock", "/generate"],
    ["/koi-pond", "/koi-pond"], ["/write-wish", "/wish-wall"], ["/repay", "/wish-wall"],
  ])("marks exactly one destination for %s", (pathname, expected) => {
    expect(GARDEN_NAVIGATION.filter((item) => isGardenRouteActive(pathname, item.href)).map((item) => item.href)).toEqual([expected]);
  });

  it("uses generated brand icons in install metadata at their declared dimensions", () => {
    for (const icon of manifest().icons ?? []) {
      expect(icon.src).toMatch(/^\/assets\/brand\/garden-v1\/logo-/);
      const file = path.join(root, "public", icon.src);
      expect(existsSync(file)).toBe(true);
      const bytes = readFileSync(file);
      expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`).toBe(icon.sizes);
    }
  });
});
