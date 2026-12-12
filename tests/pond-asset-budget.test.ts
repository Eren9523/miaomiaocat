import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

const MOBILE_ASSETS = [
  {
    budget: 130_000,
    label: "main pond texture",
    pathname: "pond-base-green.webp",
  },
  {
    budget: 130_000,
    label: "cleaned pond texture",
    pathname: "pond-base-water-clean.webp",
  },
  {
    budget: 130_000,
    label: "sunny pond bottom",
    pathname: "pond-bottom-sunny.webp",
  },
  {
    budget: 40_000,
    label: "lotus leaf layer",
    pathname: "lotus-leaves-aligned.webp",
  },
] as const;

const MOBILE_GRASS_BUDGET = 95_000;
const MOBILE_GRASS_COUNT = 13;

describe("mobile pond asset budget", () => {
  it.each(MOBILE_ASSETS)("keeps the $label within its byte budget", async (asset) => {
    const assetPath = path.join(
      process.cwd(),
      "public",
      "assets",
      "koi-pond",
      "layered",
      "v3",
      "mobile",
      asset.pathname,
    );
    const [metadata, header] = await Promise.all([
      stat(assetPath),
      readFile(assetPath).then((contents) => contents.subarray(0, 12)),
    ]);

    expect(metadata.size).toBeLessThanOrEqual(asset.budget);
    expect(header.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(header.subarray(8, 12).toString("ascii")).toBe("WEBP");
  });

  it("keeps all independently animated grass layers within their cumulative budget", async () => {
    const grassDirectory = path.join(
      process.cwd(),
      "public",
      "assets",
      "koi-pond",
      "layered",
      "v3",
      "mobile",
      "grass-clumps",
    );
    const filenames = (await readdir(grassDirectory))
      .filter((filename) => filename.endsWith(".webp"))
      .sort();

    expect(filenames).toHaveLength(MOBILE_GRASS_COUNT);
    expect(filenames).toEqual(
      Array.from(
        { length: MOBILE_GRASS_COUNT },
        (_, index) => `rim-grass-clump-${String(index + 1).padStart(2, "0")}.webp`,
      ),
    );

    const files = await Promise.all(
      filenames.map(async (filename) => {
        const filePath = path.join(grassDirectory, filename);
        const [metadata, header] = await Promise.all([
          stat(filePath),
          readFile(filePath).then((contents) => contents.subarray(0, 12)),
        ]);
        return { header, size: metadata.size };
      }),
    );

    expect(files.reduce((total, file) => total + file.size, 0)).toBeLessThanOrEqual(
      MOBILE_GRASS_BUDGET,
    );
    for (const file of files) {
      expect(file.header.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(file.header.subarray(8, 12).toString("ascii")).toBe("WEBP");
    }
  });
});
