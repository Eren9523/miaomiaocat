type RateLimitBinding = {
  limit(input: { key: string }): Promise<{ success: boolean }>;
};

type RateLimitOptions = {
  bindingName: "ADMIN_RATE_LIMITER" | "GENERATE_RATE_LIMITER";
  fallbackLimit: number;
  periodSeconds: 10 | 60;
  routeKey: string;
};

type FallbackWindow = {
  count: number;
  resetAt: number;
};

const MAX_FALLBACK_KEYS = 10_000;
const fallbackWindows = new Map<string, FallbackWindow>();

function getClientKey(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return request.headers.get("cf-connecting-ip") ?? forwarded ?? "local";
}

async function getCloudflareRateLimiter(bindingName: RateLimitOptions["bindingName"]) {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    // Requests already have a Worker context. Do not start Wrangler for plain Node smoke tests.
    const context = getCloudflareContext();
    const binding = (context.env as Record<string, unknown>)[bindingName];

    if (
      binding &&
      typeof binding === "object" &&
      "limit" in binding &&
      typeof binding.limit === "function"
    ) {
      return binding as RateLimitBinding;
    }
  } catch {
    // Plain Next.js and unit tests do not expose Cloudflare bindings.
  }

  return null;
}

function checkFallback(key: string, limit: number, periodSeconds: number) {
  const now = Date.now();
  const existing = fallbackWindows.get(key);

  if (!existing || existing.resetAt <= now) {
    if (fallbackWindows.size >= MAX_FALLBACK_KEYS) {
      for (const [candidate, window] of fallbackWindows) {
        if (window.resetAt <= now) {
          fallbackWindows.delete(candidate);
        }
      }
      if (fallbackWindows.size >= MAX_FALLBACK_KEYS) {
        fallbackWindows.delete(fallbackWindows.keys().next().value as string);
      }
    }

    fallbackWindows.set(key, {
      count: 1,
      resetAt: now + periodSeconds * 1000,
    });
    return true;
  }

  existing.count += 1;
  return existing.count <= limit;
}

export async function checkRateLimit(request: Request, options: RateLimitOptions) {
  const clientKey = `${options.routeKey}:${getClientKey(request)}`;
  const binding = await getCloudflareRateLimiter(options.bindingName);

  if (binding) {
    const result = await binding.limit({ key: clientKey });
    return result.success;
  }

  return checkFallback(clientKey, options.fallbackLimit, options.periodSeconds);
}

export function resetRateLimitFallbackForTests() {
  fallbackWindows.clear();
}
