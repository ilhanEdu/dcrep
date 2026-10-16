import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const monorepoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The shared packages ship TypeScript source; let Next transpile them.
  transpilePackages: ['@dcrep/shared', '@dcrep/scoring', '@dcrep/db'],
  experimental: {
    // Next traces which files the server bundle actually needs. It infers the
    // root from the nearest lockfile, which inside a workspace can resolve to
    // apps/web and silently drop `packages/*` from the trace — fine on Vercel,
    // which uploads the repo anyway, but on Lambda the bundle is exactly the
    // traced set, so the site would deploy and then 500 on the first import.
    // Pin it to the workspace root so the shared packages come along.
    outputFileTracingRoot: monorepoRoot,
  },
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'cdn.discordapp.com' }],
  },
  async headers() {
    // Baseline hardening headers (C16).
    //
    // The Content-Security-Policy is NOT set here any more — it's built
    // per-request in src/middleware.ts so each response carries a fresh script
    // nonce. A static header can't do that, which is why this used to fall back
    // to `script-src 'unsafe-inline'` and neutralize its own policy.
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // microphone=(self): required by the voice assistant. Camera stays denied.
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        ],
      },
    ];
  },
  webpack: (config) => {
    // The workspace packages ship TS source using NodeNext-style `.js` import
    // specifiers (e.g. `./impact.js`). Let webpack resolve those to `.ts`.
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      '.js': ['.ts', '.tsx', '.js'],
    };
    return config;
  },
};

export default nextConfig;
