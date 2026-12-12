import { describe, expect, it } from "vitest";
import { applyRecordedEdit, parseNumberedRead, replayHistory, safeRelativePath } from "../scripts/pond-history/recovery.mjs";

function toolRecords(name, input, result, time = "2026-06-28T09:00:00Z", id = "operation") {
  return [
    { timestamp: time, message: { content: [{ type: "tool_use", id, name, input }] } },
    { timestamp: time, message: { content: [{ type: "tool_result", tool_use_id: id, ...result }] } },
  ];
}

describe("historical pond recovery evidence", () => {
  it("recovers complete numbered reads without losing the final empty line", () => {
    expect(parseNumberedRead("1\tconst pond = 1;\n2\t")).toBe("const pond = 1;\n");
    expect(parseNumberedRead("1\tfirst\n2\tsecond\n")).toBe("first\nsecond\n");
  });
  it("rejects partial or truncated reads", () => {
    expect(parseNumberedRead("")).toBeNull();
    expect(parseNumberedRead("2\tsecond\n3\tthird")).toBeNull();
    expect(parseNumberedRead("1\tfirst\n3\tthird")).toBeNull();
    expect(parseNumberedRead("1\tfirst\n[truncated]")).toBeNull();
  });
  it("requires exact, unambiguous edit preimages", () => {
    expect(() => applyRecordedEdit("different", { old_string: "expected", new_string: "new" })).toThrow();
    expect(() => applyRecordedEdit("old old", { old_string: "old", new_string: "new" })).toThrow();
    expect(applyRecordedEdit("old old", { old_string: "old", new_string: "new", replace_all: true })).toBe("new new");
  });
  it("does not replay failed historical tool calls", () => {
    const file = "src/engine/pond.ts";
    const result = replayHistory(new Map([[file, "old"]]), toolRecords("Edit", { file_path: file, old_string: "old", new_string: "new" }, { is_error: true }), "2026-06-29T00:00:00Z");
    expect(result.files.get(file)).toBe("old");
    expect(result.events[0].action).toBe("skipped-unsuccessful-tool");
  });
  it("marks source gaps instead of guessing replacement code", () => {
    const file = "src/engine/pond.ts";
    const result = replayHistory(new Map([[file, "archive"]]), toolRecords("Edit", { file_path: file, old_string: "missing", new_string: "new" }, {}), "2026-06-29T00:00:00Z");
    expect(result.files.get(file)).toBe("archive");
    expect(result.unresolved[file]).toHaveLength(1);
  });
  it("recovers exact full preimages stored in successful Edit results", () => {
    const file = "src/engine/pond.ts";
    const records = toolRecords("Edit", { file_path: file, old_string: "old", new_string: "new" }, {});
    records[1].toolUseResult = { filePath: file, oldString: "old", newString: "new", originalFile: "whole old source", replaceAll: false };
    const result = replayHistory(new Map([[file, "different archive"]]), records, "2026-06-29T00:00:00Z");
    expect(result.files.get(file)).toBe("whole new source");
    expect(result.unresolved).toEqual({});
    expect(result.events[0].action).toBe("full-recorded-edit-preimage");
  });
  it.each(["filePath", "oldString", "newString", "replaceAll"])("rejects mismatched snapshot metadata: %s", (field) => {
    const file = "src/engine/pond.ts";
    const records = toolRecords("Edit", { file_path: file, old_string: "old", new_string: "new" }, {});
    records[1].toolUseResult = { filePath: file, oldString: "old", newString: "new", originalFile: "old", replaceAll: false, [field]: field === "replaceAll" ? true : "wrong" };
    const result = replayHistory(new Map([[file, "archive"]]), records, "2026-06-29T00:00:00Z");
    expect(result.files.get(file)).toBe("archive");
    expect(result.unresolved[file][0].reason).toContain("metadata mismatch");
  });
  it("ignores failed edits even if their results include originalFile", () => {
    const file = "src/engine/pond.ts";
    const records = toolRecords("Edit", { file_path: file, old_string: "old", new_string: "new" }, { is_error: true });
    records[1].toolUseResult = { filePath: file, oldString: "old", newString: "new", originalFile: "old" };
    expect(replayHistory(new Map([[file, "archive"]]), records, "2026-06-29T00:00:00Z").files.get(file)).toBe("archive");
  });
  it("does not trust results completed after the cutoff", () => {
    const file = "src/engine/pond.ts";
    const records = toolRecords("Write", { file_path: file, content: "new" }, {});
    records[1].timestamp = "2026-06-30T00:00:00Z";
    expect(replayHistory(new Map([[file, "archive"]]), records, "2026-06-29T00:00:00Z").files.get(file)).toBe("archive");
  });
  it("can close a source gap with a later complete recorded read", () => {
    const file = "src/engine/pond.ts";
    const records = [
      ...toolRecords("Edit", { file_path: file, old_string: "missing", new_string: "new" }, {}, "2026-06-28T09:00:00Z", "edit"),
      ...toolRecords("Read", { file_path: file }, { content: "1\tactual\n2\t" }, "2026-06-28T10:00:00Z", "read"),
    ];
    const result = replayHistory(new Map([[file, "archive"]]), records, "2026-06-29T00:00:00Z");
    expect(result.unresolved).toEqual({});
    expect(result.files.get(file)).toBe("actual\n");
  });
  it("does not use future log entries or partial reads to close a gap", () => {
    const file = "src/engine/pond.ts";
    const records = toolRecords("Write", { file_path: file, content: "future" }, {}, "2026-06-30T10:00:00Z");
    expect(replayHistory(new Map([[file, "archive"]]), records, "2026-06-29T00:00:00Z").files.get(file)).toBe("archive");
  });
  it.each(["../bad", "/root", "C:/bad", "good/../bad", "good\\bad"])("rejects archive traversal %s", (file) => {
    expect(safeRelativePath(file)).toBe(false);
  });
  it("allows archive paths within the destination", () => {
    expect(safeRelativePath("causticVolume/CausticPondEngine.ts")).toBe(true);
  });
  it("never writes a path escaped from the historical source tree", () => {
    const records = toolRecords("Write", { file_path: "src/engine/../../../outside.ts", content: "bad" }, {});
    expect(() => replayHistory(new Map(), records, "2026-06-29T00:00:00Z")).toThrow("Unsafe recorded path");
  });
});
