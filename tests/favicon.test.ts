import { readFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe("favicon delivery budget", () => {
  it("ships compact 16, 32 and 48 pixel PNG-backed icon entries", async () => {
    const favicon = await readFile(path.join(process.cwd(), "app", "favicon.ico"));

    expect(favicon.length).toBeLessThanOrEqual(10_000);
    expect(favicon.readUInt16LE(0)).toBe(0);
    expect(favicon.readUInt16LE(2)).toBe(1);

    const count = favicon.readUInt16LE(4);
    expect(count).toBe(3);

    const sizes: number[] = [];
    for (let index = 0; index < count; index += 1) {
      const entryOffset = 6 + index * 16;
      const width = favicon[entryOffset] || 256;
      const height = favicon[entryOffset + 1] || 256;
      const payloadLength = favicon.readUInt32LE(entryOffset + 8);
      const payloadOffset = favicon.readUInt32LE(entryOffset + 12);

      expect(height).toBe(width);
      expect(payloadOffset + payloadLength).toBeLessThanOrEqual(favicon.length);
      expect(favicon.subarray(payloadOffset, payloadOffset + 8)).toEqual(PNG_SIGNATURE);
      sizes.push(width);
    }

    expect(sizes).toEqual([16, 32, 48]);
  });
});
