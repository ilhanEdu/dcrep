import type { MetadataRoute } from 'next';

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://dcrep.app';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/pricing', '/u/', '/s/'],
        disallow: ['/dashboard', '/setup', '/api/'],
      },
    ],
    sitemap: `${appUrl}/sitemap.xml`,
  };
}
