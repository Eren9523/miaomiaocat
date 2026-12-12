import { createHash } from "node:crypto";

export const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function parseNumberedRead(content) {
  if (typeof content !== "string") return null;
  const lines = content.replaceAll("\r", "").split("\n");
  while (lines.at(-1) === "") lines.pop();
  if (!lines.length) return null;
  const recovered = [];
  for (const line of lines) {
    const match = /^(\d+)\t(.*)$/.exec(line);
    if (!match || Number(match[1]) !== recovered.length + 1) return null;
    recovered.push(match[2]);
  }
  return recovered.join("\n") + (recovered.at(-1) === "" ? "" : "\n");
}

export function applyRecordedEdit(source, input) {
  if (!input.old_string) throw new Error("Empty edit preimage");
  const matches = source.split(input.old_string).length - 1;
  if (matches === 0 || (matches !== 1 && !input.replace_all)) {
    throw new Error(`Exact preimage occurrences: ${matches}`);
  }
  return input.replace_all
    ? source.replaceAll(input.old_string, input.new_string)
    : source.replace(input.old_string, input.new_string);
}

export function replayHistory(baseFiles, records, cutoff) {
  const files = new Map(baseFiles);
  const results = new Map();
  const events = [];
  const unresolved = new Map();
  for (const record of records) {
    if (!Array.isArray(record.message?.content)) continue;
    for (const item of record.message.content) {
      if (item.type === "tool_result" && record.timestamp <= cutoff) {
        results.set(item.tool_use_id, { ...item, snapshot: record.toolUseResult });
      }
    }
  }
  for (const record of records) {
    if (record.timestamp < "2026-06-28T06:53:00Z" || record.timestamp > cutoff) continue;
    if (!Array.isArray(record.message?.content)) continue;
    for (const item of record.message.content) {
      if (item.type !== "tool_use" || !["Read", "Write", "Edit"].includes(item.name)) continue;
      const path = (item.input.file_path || "").replaceAll("\\", "/");
      const offset = path.indexOf("src/engine/");
      if (offset < 0) continue;
      const file = path.slice(offset);
      if (!safeRelativePath(file)) throw new Error(`Unsafe recorded path: ${file}`);
      const result = results.get(item.id);
      if (!result || result.is_error) {
        events.push({ file, id: item.id, time: record.timestamp, action: "skipped-unsuccessful-tool" });
        continue;
      }
      if (item.name === "Read") {
        if (item.input.offset || item.input.limit) continue;
        const content = parseNumberedRead(result.content);
        if (content === null) continue;
        files.set(file, content);
        unresolved.delete(file);
        events.push({ file, id: item.id, time: record.timestamp, action: "full-recorded-read", sha256: digest(content) });
        continue;
      }
      try {
        const snapshot = result.snapshot;
        const hasSnapshot = item.name === "Edit" && typeof snapshot?.originalFile === "string";
        if (hasSnapshot && (snapshot.filePath?.replaceAll("\\", "/") !== path ||
          snapshot.oldString !== item.input.old_string || snapshot.newString !== item.input.new_string ||
          Boolean(snapshot.replaceAll) !== Boolean(item.input.replace_all))) {
          throw new Error("Recorded edit snapshot metadata mismatch");
        }
        const before = hasSnapshot ? snapshot.originalFile : files.get(file) || "";
        const content = item.name === "Write" ? item.input.content : applyRecordedEdit(before, item.input);
        if (hasSnapshot) {
          events.push({ file, id: item.id, time: record.timestamp, action: "full-recorded-edit-preimage", sha256: digest(before), differsFromArchiveReplay: before !== files.get(file) });
          unresolved.delete(file);
        }
        files.set(file, content);
        if (item.name === "Write") unresolved.delete(file);
        events.push({ file, id: item.id, time: record.timestamp, action: item.name, sha256: digest(content) });
      } catch (error) {
        const issues = unresolved.get(file) || [];
        issues.push({ id: item.id, time: record.timestamp, reason: error.message, preimageSha256: digest(item.input.old_string) });
        unresolved.set(file, issues);
      }
    }
  }
  return { files, events, unresolved: Object.fromEntries(unresolved) };
}

export function safeRelativePath(value) {
  return Boolean(value) && !value.startsWith("/") && !value.includes("\\") &&
    !value.includes(":") && !value.split("/").some((part) => part === ".." || part === ".");
}
