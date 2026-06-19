/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The shared packages ship TypeScript source; let Next transpile them.
  transpilePackages: ['@dcrep/shared', '@dcrep/scoring', '@dcrep/db'],
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'cdn.discordapp.com' }],
  },
};

export default nextConfig;
