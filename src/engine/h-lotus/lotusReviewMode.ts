export function isLocalLotusReview(location: { hostname: string; search: string }) {
  const query = new URLSearchParams(location.search);
  return ["127.0.0.1", "localhost"].includes(location.hostname)
    && query.has("lotusDebug")
    && query.get("lotus") !== "original";
}
