/**
 * Per-request Content-Security-Policy with a script nonce.
 *
 * The static CSP in next.config.mjs shipped `script-src 'self' 'unsafe-inline'`,
 * which makes the policy decorative: 'unsafe-inline' permits exactly the
 * injected-script class of attack a CSP exists to stop. Next.js needs *some* way
 * to run its own hydration scripts, so the fix is a fresh nonce per request —
 * Next reads it from the request CSP header and stamps it onto its own tags,
 * and anything else inline is refused.
 *
 * `style-src` deliberately keeps 'unsafe-inline'. The app styles almost entirely
 * through React `style={{}}` props, and nonces don't apply to style attributes,
 * so removing it would break every page. Closing that requires migrating those
 * to classes — tracked separately; scripts are the half that actually matters
 * for XSS.
 */

import { NextResponse, type NextRequest } from 'next/server';

function buildCsp(nonce: string, dev: boolean): string {
  const livekitUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL ?? '';
  const livekitOrigins = livekitUrl ? [livekitUrl, livekitUrl.replace(/^ws/, 'http')] : [];

  return [
    "default-src 'self'",
    // 'strict-dynamic' lets Next's nonced bootstrap load the chunks it needs
    // without enumerating them. Older browsers ignore it and fall back to
    // 'self', which is why that stays listed.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://cdn.discordapp.com https://cdn.jsdelivr.net",
    "font-src 'self' data:",
    [
      "connect-src 'self' https://discord.com https://api.stripe.com",
      ...new Set([
        ...livekitOrigins,
        ...(dev ? ['ws://localhost:7880', 'http://localhost:7880'] : []),
      ]),
    ].join(' '),
    "media-src 'self' blob:",
    "form-action 'self' https://discord.com https://checkout.stripe.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ');
}

export function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV !== 'production';
  const csp = buildCsp(nonce, dev);

  // Next.js picks the nonce up from the CSP on the *request* headers and applies
  // it to the scripts it renders; the response header is what the browser then
  // enforces. Both are required.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    /*
     * HTML documents only. Static assets and image optimisation carry no inline
     * scripts, and running this on them would burn a nonce per asset request.
     */
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
