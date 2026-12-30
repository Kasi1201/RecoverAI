type RateLimitBucket = { count: number; resetsAt: number };

const buckets = new Map<string, RateLimitBucket>();

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export function checkRateLimit(
  key: string,
  limit = 120,
  windowMs = 60_000,
  now = Date.now(),
): RateLimitResult {
  const existing = buckets.get(key);
  const bucket = !existing || existing.resetsAt <= now
    ? { count: 0, resetsAt: now + windowMs }
    : existing;

  bucket.count += 1;
  buckets.set(key, bucket);

  if (buckets.size > 1_000) {
    for (const [bucketKey, value] of buckets) {
      if (value.resetsAt <= now) buckets.delete(bucketKey);
    }
  }

  return {
    allowed: bucket.count <= limit,
    remaining: Math.max(0, limit - bucket.count),
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetsAt - now) / 1_000)),
  };
}

// `x-forwarded-for` / `x-real-ip` are ordinary client-supplied HTTP headers
// unless a reverse proxy in front of this app is configured to strip any
// client-supplied copy and set its own. Trusting them unconditionally lets a
// client mint an unlimited number of rate-limit buckets simply by sending a
// different header value on every request, defeating sign-in/reauth/webhook
// throttling entirely.
//
// M05.1 fix: proxy headers are only trusted when explicitly enabled via
// RECOVERAI_TRUST_PROXY_HEADERS=true, which the deployer sets only when the
// app sits behind a reverse proxy that overwrites (not appends to) inbound
// x-forwarded-for / x-real-ip before forwarding the request. See
// M05_SECURITY.md "Production proxy configuration" for the exact
// requirement. When proxy trust is not enabled, or the trusted proxy sent no
// identity header, requests fall back to a single shared bucket rather than
// a per-header bucket: this is a deliberate fail-safe (a stricter, shared
// budget) instead of failing open (unlimited spoofed per-header budgets).
const UNTRUSTED_SHARED_IDENTITY = "untrusted-shared";

type EnvLike = Record<string, string | undefined>;

export function isTrustProxyHeadersEnabled(env: EnvLike = process.env) {
  return env.RECOVERAI_TRUST_PROXY_HEADERS === "true";
}

export function requestIdentity(headers: Headers, env: EnvLike = process.env) {
  if (!isTrustProxyHeadersEnabled(env)) return UNTRUSTED_SHARED_IDENTITY;

  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return `proxy:${forwarded}`;
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return `proxy:${realIp}`;
  return UNTRUSTED_SHARED_IDENTITY;
}

export function resetRateLimitForTests() {
  buckets.clear();
}
