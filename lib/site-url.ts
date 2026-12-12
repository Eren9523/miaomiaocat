type Environment = Readonly<Record<string, string | undefined>>;

export class PublicSiteUrlConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PublicSiteUrlConfigurationError";
  }
}

function isLocalHostname(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export function resolvePublicSiteUrl(
  environment: Environment = process.env,
): URL | null {
  const value = environment.NEXT_PUBLIC_SITE_URL?.trim();
  if (!value) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new PublicSiteUrlConfigurationError(
      "NEXT_PUBLIC_SITE_URL must be a valid absolute URL",
    );
  }

  const localHttp = url.protocol === "http:" && isLocalHostname(url.hostname);
  if (
    (url.protocol !== "https:" && !localHttp) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.pathname !== "/" && url.pathname !== "")
  ) {
    throw new PublicSiteUrlConfigurationError(
      "NEXT_PUBLIC_SITE_URL must be an HTTPS origin without credentials, path, query, or hash",
    );
  }

  return new URL(url.origin);
}
