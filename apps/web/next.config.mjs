/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The shared packages ship TypeScript source; let Next transpile them.
  transpilePackages: ['@dcrep/shared', '@dcrep/scoring', '@dcrep/db'],
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'cdn.discordapp.com' }],
  },
  async headers() {
    // Baseline hardening headers (C16) + a Content-Security-Policy (D20). The app
    // uses React inline `style=` attributes, so style-src needs 'unsafe-inline';
    // dev needs 'unsafe-eval' for HMR.
    const dev = process.env.NODE_ENV !== 'production';
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
      "style-src 'self' 'unsafe-inline'",
      // cdn.jsdelivr.net serves the pinned Twemoji SVGs (consistent emoji).
      "img-src 'self' data: https://cdn.discordapp.com https://cdn.jsdelivr.net",
      "font-src 'self' data:",
      "connect-src 'self' https://discord.com https://api.stripe.com",
      "form-action 'self' https://discord.com https://checkout.stripe.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
    ].join('; ');
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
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
