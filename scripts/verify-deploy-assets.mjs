import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const projectRoot = process.cwd();
const verifyBuildOutput = process.argv.includes("--output");
const publicRoot = verifyBuildOutput
  ? path.join(projectRoot, ".open-next", "assets")
  : path.join(projectRoot, "public");
const deployAssetRoot = path.join(publicRoot, "assets");
const ignoreFile = path.join(publicRoot, ".assetsignore");
const sourceRoots = [
  "app",
  "components",
  "data",
  "lib",
  "src/components",
  "src/engine",
];
const sourceExtensions = new Set([".css", ".js", ".jsx", ".ts", ".tsx"]);
const assetUrlPattern = /\/assets\/[A-Za-z0-9._/-]+\.(?:avif|gif|glb|hdr|jpe?g|mp4|png|svg|webm|webp)/g;
const implicitIgnorePaths = new Set([".assetsignore", "_headers", "_redirects"]);

function toPosix(value) {
  return value.split(path.sep).join("/");
}

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(absolutePath)));
    } else if (entry.isFile()) {
      files.push(absolutePath);
    }
  }

  return files;
}

function globToRegExp(pattern) {
  let expression = "^";

  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index];
    if (character === "*" && pattern[index + 1] === "*") {
      expression += ".*";
      index += 1;
    } else if (character === "*") {
      expression += "[^/]*";
    } else if (character === "?") {
      expression += "[^/]";
    } else {
      expression += character.replace(/[|\\{}()[\]^$+?.]/g, "\\$&");
    }
  }

  return new RegExp(`${expression}$`);
}

async function loadIgnoreMatchers() {
  const contents = await readFile(ignoreFile, "utf8");
  const patterns = contents
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));

  const unsupported = patterns.filter((pattern) => pattern.startsWith("!"));
  if (unsupported.length > 0) {
    throw new Error(
      `verify-deploy-assets does not support negated .assetsignore rules: ${unsupported.join(", ")}`
    );
  }

  return patterns.map((pattern) => globToRegExp(pattern.replace(/^\//, "")));
}

async function collectRuntimeAssetPaths() {
  const runtimeAssets = new Set();

  for (const sourceRoot of sourceRoots) {
    const absoluteRoot = path.join(projectRoot, sourceRoot);
    const sourceFiles = (await walk(absoluteRoot)).filter((file) =>
      sourceExtensions.has(path.extname(file))
    );

    for (const sourceFile of sourceFiles) {
      const contents = await readFile(sourceFile, "utf8");
      for (const match of contents.matchAll(assetUrlPattern)) {
        runtimeAssets.add(match[0].slice(1));
      }
    }
  }

  // Layered koi URLs share a template-string base so the literal URL scanner
  // cannot see their complete paths. Expand the declared filenames here.
  const layeredFishSource = await readFile(
    path.join(projectRoot, "src/engine/layeredFish.ts"),
    "utf8"
  );
  const baseMatch = layeredFishSource.match(/const A = "([^"]+)"/);
  if (!baseMatch) {
    throw new Error("Could not resolve the layered koi asset base path.");
  }
  for (const match of layeredFishSource.matchAll(/\$\{A\}\/([A-Za-z0-9._-]+\.webp)/g)) {
    runtimeAssets.add(`${baseMatch[1].slice(1)}/${match[1]}`);
  }

  // These URLs are assembled at runtime by the garden components and pond engine.
  for (const icon of ["home", "write", "pond", "wish"]) {
    runtimeAssets.add(`assets/brand/garden-v1/${icon}.webp`);
  }
  for (const scene of ["reading-garden", "writing-veranda"]) {
    for (const width of [640, 1280]) {
      runtimeAssets.add(`assets/brand/watercolor-v2/${scene}-${width}.webp`);
    }
  }
  for (let index = 1; index <= 26; index += 1) {
    const number = String(index).padStart(2, "0");
    runtimeAssets.add(`assets/pond-h/fish-flat/koi-${number}.png`);
    runtimeAssets.add(`assets/pond-h/mobile/fish-flat/koi-${number}.webp`);
  }

  return runtimeAssets;
}

function listDifference(left, right) {
  return [...left].filter((value) => !right.has(value)).sort();
}

function formatList(title, values) {
  if (values.length === 0) {
    return null;
  }
  return `${title}:\n${values.map((value) => `  - ${value}`).join("\n")}`;
}

const [ignoreMatchers, runtimeAssets, publicFiles] = await Promise.all([
  loadIgnoreMatchers(),
  collectRuntimeAssetPaths(),
  walk(deployAssetRoot),
]);

const publicAssets = new Set(
  publicFiles.map((file) => toPosix(path.relative(publicRoot, file)))
);
const ignoredAssets = new Set(
  [...publicAssets].filter((asset) => ignoreMatchers.some((matcher) => matcher.test(asset)))
);
const includedAssets = new Set(
  [...publicAssets].filter((asset) => !ignoredAssets.has(asset))
);

const missingRuntimeAssets = listDifference(runtimeAssets, publicAssets);
const ignoredRuntimeAssets = [...runtimeAssets]
  .filter((asset) => ignoredAssets.has(asset))
  .sort();
const unexpectedDeployAssets = listDifference(includedAssets, runtimeAssets);
const failures = [
  formatList("Runtime assets missing from public", missingRuntimeAssets),
  formatList("Runtime assets excluded by .assetsignore", ignoredRuntimeAssets),
  formatList("Unreferenced assets still included in deployment", unexpectedDeployAssets),
].filter(Boolean);

if (failures.length > 0) {
  console.error(failures.join("\n\n"));
  process.exitCode = 1;
} else {
  const includedBytes = (
    await Promise.all(
      [...includedAssets].map(async (asset) => (await stat(path.join(publicRoot, asset))).size)
    )
  ).reduce((total, size) => total + size, 0);
  const ignoredBytes = (
    await Promise.all(
      [...ignoredAssets].map(async (asset) => (await stat(path.join(publicRoot, asset))).size)
    )
  ).reduce((total, size) => total + size, 0);

  if (verifyBuildOutput) {
    const outputFiles = await walk(publicRoot);
    const deployedOutputFiles = outputFiles.filter((file) => {
      const relativePath = toPosix(path.relative(publicRoot, file));
      return (
        !implicitIgnorePaths.has(relativePath) &&
        !ignoreMatchers.some((matcher) => matcher.test(relativePath))
      );
    });
    const deployedOutputBytes = (
      await Promise.all(deployedOutputFiles.map(async (file) => (await stat(file)).size))
    ).reduce((total, size) => total + size, 0);

    console.log(
      `OpenNext asset contract OK: ${deployedOutputFiles.length} deploy files / ${(deployedOutputBytes / 1048576).toFixed(2)} MiB; ` +
        `${includedAssets.size} runtime public assets retained.`
    );
  } else {
    console.log(
      `Deploy asset contract OK: ${includedAssets.size} runtime files / ${(includedBytes / 1048576).toFixed(2)} MiB; ` +
        `${ignoredAssets.size} authoring files / ${(ignoredBytes / 1048576).toFixed(2)} MiB excluded.`
    );
  }
}
