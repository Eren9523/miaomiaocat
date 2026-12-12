import { getDeepSeekRuntimeStatus } from "@/lib/deepseek";

export const dynamic = "force-dynamic";

export function GET() {
  const requestId = crypto.randomUUID();
  const generation = getDeepSeekRuntimeStatus();
  const ready = generation.ready;

  return Response.json(
    {
      generation,
      requestId,
      schemaVersion: 1,
      status: ready ? "ok" : "degraded",
    },
    {
      status: ready ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
        "X-Request-Id": requestId,
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}
