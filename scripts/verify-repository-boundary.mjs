import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";

const forbiddenTrackedPrefixes = [
  ".next/",
  ".open-next/",
  ".playwright-cli/",
  ".wrangler/",
  "coverage/",
  "output/",
  "test-results/",
];
const ignoredDirectoryProbes = forbiddenTrackedPrefixes.map(
  (prefix) => `${prefix}__repository-boundary-probe__`,
);
const githubHardLimitBytes = 100 * 1024 * 1024;

function runGit(args, options = {}) {
  const result = spawnSync("git", args, {
    cwd: process.cwd(),
    encoding: "utf8",
    ...options,
  });

  if (result.error) {
    throw result.error;
  }

  return result;
}

const trackedResult = runGit(["ls-files", "-z"]);
if (trackedResult.status !== 0) {
  throw new Error(trackedResult.stderr.trim() || "Could not list tracked files.");
}

const trackedFiles = trackedResult.stdout.split("\0").filter(Boolean);
const forbiddenTrackedFiles = trackedFiles.filter((file) =>
  forbiddenTrackedPrefixes.some((prefix) => file.startsWith(prefix)),
);
const oversizedTrackedFiles = trackedFiles
  .map((file) => ({ file, bytes: statSync(file).size }))
  .filter(({ bytes }) => bytes >= githubHardLimitBytes)
  .sort((left, right) => right.bytes - left.bytes);
const unignoredProbes = ignoredDirectoryProbes.filter((probe) => {
  const result = runGit(["check-ignore", "--quiet", "--no-index", probe]);
  return result.status !== 0;
});

const failures = [];
if (forbiddenTrackedFiles.length > 0) {
  failures.push(
    `Generated or local-only files are tracked:\n${forbiddenTrackedFiles
      .map((file) => `  - ${file}`)
      .join("\n")}`,
  );
}
if (oversizedTrackedFiles.length > 0) {
  failures.push(
    `Tracked files meet or exceed GitHub's 100 MiB hard limit:\n${oversizedTrackedFiles
      .map(({ file, bytes }) => `  - ${file} (${(bytes / 1048576).toFixed(2)} MiB)`)
      .join("\n")}`,
  );
}
if (unignoredProbes.length > 0) {
  failures.push(
    `Local-only directories are not protected by .gitignore:\n${unignoredProbes
      .map((probe) => `  - ${probe}`)
      .join("\n")}`,
  );
}

if (failures.length > 0) {
  console.error(failures.join("\n\n"));
  process.exitCode = 1;
} else {
  const trackedBytes = trackedFiles.reduce(
    (total, file) => total + statSync(file).size,
    0,
  );
  const largestTrackedBytes = trackedFiles.reduce(
    (largest, file) => Math.max(largest, statSync(file).size),
    0,
  );

  console.log(
    `Repository boundary OK: ${trackedFiles.length} tracked files / ${(trackedBytes / 1048576).toFixed(2)} MiB; ` +
      `largest tracked file ${(largestTrackedBytes / 1048576).toFixed(2)} MiB; ` +
      `${forbiddenTrackedPrefixes.length} local-only roots protected.`,
  );
}
