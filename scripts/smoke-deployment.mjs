const pageRoutes = [
  "/",
  "/generate",
  "/koi-pond",
  "/wish-wall",
  "/write-wish",
  "/repay",
  "/feed",
  "/result",
  "/result/mock",
  "/admin",
];

function readArguments(argv) {
  const options = {
    allowPaidGeneration: false,
    baseUrl: process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000",
    includeGeneration: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--base-url") {
      options.baseUrl = argv[index + 1] || "";
      index += 1;
    } else if (argument === "--generation") {
      options.includeGeneration = true;
    } else if (argument === "--allow-paid-generation") {
      options.allowPaidGeneration = true;
      options.includeGeneration = true;
    } else if (argument === "--help") {
      console.log(`Usage: npm run smoke:deployment -- [options]

Options:
  --base-url <url>           Target URL (default: http://127.0.0.1:3000)
  --generation               Run one valid generation only in mock mode
  --allow-paid-generation    Explicitly allow one live model request

The default smoke test never sends a valid provider request.`);
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  const parsedBaseUrl = new URL(options.baseUrl);
  if (
    !["http:", "https:"].includes(parsedBaseUrl.protocol) ||
    parsedBaseUrl.username ||
    parsedBaseUrl.password
  ) {
    throw new Error("Smoke base URL must be an HTTP(S) origin without credentials.");
  }
  parsedBaseUrl.pathname = parsedBaseUrl.pathname.replace(/\/+$/, "");
  parsedBaseUrl.search = "";
  parsedBaseUrl.hash = "";
  options.baseUrl = parsedBaseUrl.toString().replace(/\/$/, "");

  return options;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function request(baseUrl, pathname, init) {
  try {
    return await fetch(`${baseUrl}${pathname}`, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(pathname === "/api/generate" ? 95_000 : 20_000),
    });
  } catch (error) {
    throw new Error(
      `${pathname} request failed: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }
}

const options = readArguments(process.argv.slice(2));
const routeResults = [];
let homeHtml = "";

for (const route of pageRoutes) {
  const response = await request(options.baseUrl, route);
  assert(response.status === 200, `${route} returned ${response.status}`);
  assert(
    response.headers.get("content-type")?.includes("text/html"),
    `${route} did not return HTML`,
  );
  routeResults.push({ route, status: response.status });
  const html = await response.text();
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (canonical) {
    assert(new URL(canonical).pathname === route, `${route} canonical points to ${canonical}`);
  }

  if (route === "/") {
    homeHtml = html;
    assert(
      response.headers.get("content-security-policy")?.includes("default-src 'self'"),
      "Home page is missing the expected Content-Security-Policy",
    );
    assert(
      response.headers.get("x-content-type-options") === "nosniff",
      "Home page is missing X-Content-Type-Options: nosniff",
    );
    assert(
      response.headers.get("x-frame-options") === "DENY",
      "Home page is missing X-Frame-Options: DENY",
    );
    assert(
      homeHtml.includes('rel="apple-touch-icon"'),
      "Home page is missing an Apple touch icon",
    );
  }
}

const legacyPondResponse = await fetch(`${options.baseUrl}/pond`, {
  redirect: "manual",
  signal: AbortSignal.timeout(20_000),
});
const legacyPondLocation = legacyPondResponse.headers.get("location");
assert(
  legacyPondResponse.status === 308,
  `/pond returned ${legacyPondResponse.status} instead of a permanent redirect`,
);
assert(
  legacyPondLocation &&
    new URL(legacyPondLocation, options.baseUrl).pathname === "/koi-pond",
  "/pond did not redirect to /koi-pond",
);

const faviconResponse = await request(options.baseUrl, "/favicon.ico");
const faviconBytes = await faviconResponse.arrayBuffer();
assert(faviconResponse.status === 200, "Favicon did not return 200");
assert(
  faviconResponse.headers.get("content-type")?.includes("image/x-icon"),
  "Favicon has an unexpected content type",
);
assert(
  faviconBytes.byteLength <= 10_000,
  `Favicon exceeds its 10 KB transfer budget (${faviconBytes.byteLength} bytes)`,
);

const manifestResponse = await request(options.baseUrl, "/manifest.webmanifest");
assert(manifestResponse.status === 200, "Web manifest did not return 200");
assert(
  manifestResponse.headers.get("content-type")?.includes("application/manifest+json"),
  "Web manifest has an unexpected content type",
);
const manifest = await manifestResponse.json().catch(() => null);
assert(manifest?.id === "/", "Web manifest is missing the stable app id");
assert(manifest?.scope === "/", "Web manifest scope is invalid");
for (const size of ["192x192", "512x512"]) {
  const icon = manifest?.icons?.find(
    (candidate) => candidate?.sizes === size && candidate?.type === "image/png",
  );
  assert(icon?.src, `Web manifest is missing its ${size} PNG icon`);
  const iconResponse = await request(options.baseUrl, icon.src);
  assert(iconResponse.status === 200, `${size} manifest icon did not return 200`);
  assert(
    iconResponse.headers.get("content-type")?.includes("image/png"),
    `${size} manifest icon has an unexpected content type`,
  );
}

const environmentSizes = await Promise.all(
  ["bed", "rim", "flowers", "grasses"].map(async (layer) => {
    const asset = await request(options.baseUrl, `/assets/pond-lotus/${layer}-garden.webp`);
    assert(asset.status === 200, `Missing garden pond layer: ${layer}`);
    assert(asset.headers.get("content-type")?.includes("image/webp"), `Invalid garden layer: ${layer}`);
    return (await asset.arrayBuffer()).byteLength;
  }),
);
const gardenBytes = environmentSizes.reduce((total, size) => total + size, 0);
assert(gardenBytes < 1_050_000, `Garden environment exceeds its budget (${gardenBytes} bytes)`);

const mobilePondBaseResponse = await request(
  options.baseUrl,
  "/assets/koi-pond/layered/v3/mobile/pond-base-green.webp",
);
const mobilePondBaseBytes = await mobilePondBaseResponse.arrayBuffer();
assert(mobilePondBaseResponse.status === 200, "Mobile pond base did not return 200");
assert(
  mobilePondBaseResponse.headers.get("content-type")?.includes("image/webp"),
  "Mobile pond base has an unexpected content type",
);
assert(
  mobilePondBaseBytes.byteLength <= 130_000,
  `Mobile pond base exceeds its 130 KB budget (${mobilePondBaseBytes.byteLength} bytes)`,
);

const mobileLotusLeavesResponse = await request(
  options.baseUrl,
  "/assets/koi-pond/layered/v3/mobile/lotus-leaves-aligned.webp",
);
const mobileLotusLeavesBytes = await mobileLotusLeavesResponse.arrayBuffer();
assert(mobileLotusLeavesResponse.status === 200, "Mobile lotus leaves did not return 200");
assert(
  mobileLotusLeavesResponse.headers.get("content-type")?.includes("image/webp"),
  "Mobile lotus leaves have an unexpected content type",
);
assert(
  mobileLotusLeavesBytes.byteLength <= 40_000,
  `Mobile lotus leaves exceed their 40 KB budget (${mobileLotusLeavesBytes.byteLength} bytes)`,
);

const mobileGrassPaths = Array.from(
  { length: 13 },
  (_, index) =>
    `/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-${String(
      index + 1,
    ).padStart(2, "0")}.webp`,
);
const mobileGrassResponses = await Promise.all(
  mobileGrassPaths.map((pathname) => request(options.baseUrl, pathname)),
);
let mobileGrassBytes = 0;
for (const [index, response] of mobileGrassResponses.entries()) {
  const pathname = mobileGrassPaths[index];
  assert(response.status === 200, `${pathname} did not return 200`);
  assert(
    response.headers.get("content-type")?.includes("image/webp"),
    `${pathname} has an unexpected content type`,
  );
  mobileGrassBytes += (await response.arrayBuffer()).byteLength;
}
assert(
  mobileGrassBytes <= 95_000,
  `Mobile grass layers exceed their cumulative 95 KB budget (${mobileGrassBytes} bytes)`,
);

const robotsResponse = await request(options.baseUrl, "/robots.txt");
const robotsText = await robotsResponse.text();
assert(robotsResponse.status === 200, "robots.txt did not return 200");
for (const path of ["/admin", "/api/", "/result/mock"]) {
  assert(
    robotsText.includes(`Disallow: ${path}`),
    `robots.txt does not protect ${path}`,
  );
}

const sitemapResponse = await request(options.baseUrl, "/sitemap.xml");
const sitemapText = await sitemapResponse.text();
assert(sitemapResponse.status === 200, "sitemap.xml did not return 200");
assert(
  sitemapResponse.headers.get("content-type")?.includes("application/xml"),
  "sitemap.xml has an unexpected content type",
);
assert(
  !/https?:\/\/(localhost|127\.0\.0\.1|example\.invalid)/i.test(sitemapText),
  "sitemap.xml contains a placeholder or local origin",
);

const healthResponse = await request(options.baseUrl, "/api/health");
const health = await healthResponse.json().catch(() => null);
assert(healthResponse.status === 200, `/api/health returned ${healthResponse.status}`);
assert(health?.schemaVersion === 1, "/api/health schema version is invalid");
assert(health?.status === "ok", "/api/health did not report ok");
assert(health?.generation?.ready === true, "Generation provider is not ready");
assert(
  healthResponse.headers.get("cache-control")?.includes("no-store"),
  "/api/health must not be cached",
);
assert(
  healthResponse.headers.get("x-request-id") === health?.requestId,
  "/api/health request ID mismatch",
);

const invalidGenerationResponse = await request(options.baseUrl, "/api/generate", {
  body: "{}",
  headers: { "Content-Type": "application/json" },
  method: "POST",
});
const invalidGeneration = await invalidGenerationResponse.json().catch(() => null);
assert(
  invalidGenerationResponse.status === 400,
  `Invalid generation request returned ${invalidGenerationResponse.status}`,
);
assert(
  invalidGeneration?.code === "invalid_payload",
  "Invalid generation request did not return the stable error code",
);
assert(
  invalidGenerationResponse.headers.get("x-request-id") === invalidGeneration?.requestId,
  "Generation error request ID mismatch",
);

const adminSessionResponse = await request(options.baseUrl, "/api/admin/session");
const adminSession = await adminSessionResponse.json().catch(() => null);
assert(
  adminSessionResponse.status === 401 && adminSession?.authenticated === false,
  "Unauthenticated admin session boundary is not closed",
);

let generationCheck = "skipped_by_default";
if (options.includeGeneration) {
  if (health.generation.mode !== "mock" && !options.allowPaidGeneration) {
    throw new Error(
      "Refusing a live model request. Re-run with --allow-paid-generation after approval.",
    );
  }

  const generationResponse = await request(options.baseUrl, "/api/generate", {
    body: JSON.stringify({
      chineseIdea: "大学生应该合理使用人工智能工具，同时保持独立思考。",
      difficulty: "simple",
      examType: "CET-4",
      expressionStyle: "natural",
      lazyAnswers: [],
      questionType: "opinion",
    }),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  const generation = await generationResponse.json().catch(() => null);
  assert(
    generationResponse.status === 200,
    `Valid generation request returned ${generationResponse.status}`,
  );
  assert(
    generation?.provider === health.generation.mode,
    "Generation response provider did not match health status",
  );
  assert(generation?.result, "Generation response did not include a result");
  generationCheck =
    generation.provider === "mock" ? "mock_passed" : `live_${generation.provider}_passed`;
}

console.log(
  JSON.stringify(
    {
      adminBoundary: "unauthenticated_401",
      baseUrl: options.baseUrl,
      generationCheck,
      generationMode: health.generation.mode,
      health: health.status,
      invalidGenerationBoundary: "400_invalid_payload",
      legacyPondRedirect: "308_to_/koi-pond",
      faviconBudget: `${faviconBytes.byteLength}_bytes`,
      manifest: "ok",
      gardenEnvironmentBudget: `${gardenBytes}_bytes_4_files`,
      mobileGrassBudget: `${mobileGrassBytes}_bytes_13_files`,
      mobileLotusLeavesBudget: `${mobileLotusLeavesBytes.byteLength}_bytes`,
      mobilePondBaseBudget: `${mobilePondBaseBytes.byteLength}_bytes`,
      pwaIcons: "192_512_and_apple_ok",
      seoRoutes: "robots_and_sitemap_ok",
      routes: routeResults,
      securityHeaders: "ok",
    },
    null,
    2,
  ),
);
