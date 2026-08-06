/**
 * BYOK base-URL validation (SSRF guard).
 *
 * Server admins choose their own judge provider, and for `custom` / `ollama`
 * they supply the endpoint. That endpoint is then fetched **server-side** from
 * the bot host and from Vercel functions, and the upstream response is parsed —
 * so an unvalidated URL is a full server-side request primitive available to
 * anyone who can create a Discord server and install the bot. It reaches cloud
 * metadata endpoints (169.254.169.254), anything on localhost, and anything in
 * the deployment's private network.
 *
 * Policy:
 *  - https only (except an explicitly opted-in local Ollama, see below)
 *  - no credentials, no non-standard ports
 *  - hostname must not be a private, loopback, link-local, or otherwise
 *    special-use address
 *
 * DNS rebinding is not fully solved here — a hostname that resolves to a public
 * address at validation time can resolve to a private one at fetch time. The
 * durable fix is to pin the resolved address at connect time via a custom
 * agent; until then this closes the direct-literal and obvious-hostname cases,
 * which is what an attacker reaches for first.
 */

/** Set AI_JUDGE_ALLOW_LOCAL=true only for a self-hosted deployment running Ollama locally. */
function allowLocal(): boolean {
  return (process.env.AI_JUDGE_ALLOW_LOCAL ?? '').trim().toLowerCase() === 'true';
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  // Cloud instance-metadata aliases.
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

/** Suffixes that only ever resolve inside a private network. */
const BLOCKED_SUFFIXES = ['.local', '.internal', '.localdomain', '.home.arpa'];

function isPrivateIpv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const parts = m.slice(1, 5).map(Number);
  if (parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return true; // malformed → refuse
  const [a, b] = parts as [number, number, number, number];

  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local + cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 + 192.0.2.0/24 (TEST-NET-1)
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

function isPrivateIpv6(host: string): boolean {
  // URL parsing gives bracketed IPv6; normalize.
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (!h.includes(':')) return false;
  if (h === '::' || h === '::1') return true; // unspecified + loopback
  if (h.startsWith('fe80')) return true; // link-local
  if (/^f[cd]/.test(h)) return true; // unique-local fc00::/7

  // IPv4-mapped addresses. WHATWG URL parsing rewrites the dotted form
  // (::ffff:169.254.169.254) into hextets (::ffff:a9fe:a9fe), so both shapes
  // have to be unwrapped before the v4 rules can be applied.
  const dotted = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(h);
  if (dotted?.[1]) return isPrivateIpv4(dotted[1]);

  const hextets = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(h);
  if (hextets) {
    const hi = parseInt(hextets[1]!, 16);
    const lo = parseInt(hextets[2]!, 16);
    const v4 = [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff].join('.');
    return isPrivateIpv4(v4);
  }

  return false;
}

export interface BaseUrlCheck {
  ok: boolean;
  /** Normalized URL (no trailing slash) when ok. */
  url?: string;
  error?: string;
}

/**
 * Validate an admin-supplied provider base URL. Returns a normalized URL or a
 * message safe to show the admin.
 */
export function validateProviderBaseUrl(raw: string): BaseUrlCheck {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return { ok: false, error: 'Enter a base URL for this provider.' };
  if (trimmed.length > 300) return { ok: false, error: 'That base URL is too long.' };

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: 'That is not a valid URL. It should look like https://api.example.com/v1' };
  }

  const local = allowLocal();
  const httpsOnly = !local;
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    return {
      ok: false,
      error: httpsOnly
        ? 'The base URL must use https://.'
        : 'The base URL must use https:// (or http:// for a local provider).',
    };
  }

  if (url.username || url.password) {
    return { ok: false, error: 'Remove the credentials from the base URL — put the key in the API key field.' };
  }

  const host = url.hostname.toLowerCase();
  if (!host) return { ok: false, error: 'That URL has no host.' };

  if (!local) {
    if (BLOCKED_HOSTNAMES.has(host) || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
      return { ok: false, error: 'That host is not reachable from dcRep. Use a public https endpoint.' };
    }
    if (isPrivateIpv4(host) || isPrivateIpv6(host)) {
      return { ok: false, error: 'Private and loopback addresses are not allowed. Use a public https endpoint.' };
    }
    // A bare hostname with no dot is almost always an internal service name.
    if (!host.includes('.') && !host.includes(':')) {
      return { ok: false, error: 'Use a fully-qualified public hostname.' };
    }
  }

  // Non-standard ports are a scanning primitive and no real provider needs one.
  if (url.port && !['', '80', '443', ...(local ? ['11434'] : [])].includes(url.port)) {
    return { ok: false, error: 'Only the standard https port is allowed.' };
  }

  return { ok: true, url: `${url.origin}${url.pathname.replace(/\/+$/, '')}` };
}
