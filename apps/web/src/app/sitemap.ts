import type { MetadataRoute } from 'next';
import { DOCS_FLAT, hrefFor } from './docs/nav';

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://dcrep.xyz';

export default function sitemap(): MetadataRoute.Sitemap {
  // Static marketing surfaces. Profile/leaderboard pages are per-entity and
  // discovered via links rather than enumerated here.
  return [
    { url: appUrl, changeFrequency: 'weekly', priority: 1 },
    { url: `${appUrl}/pricing`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${appUrl}/crypto`, changeFrequency: 'monthly', priority: 0.8 },
    ...DOCS_FLAT.map((p) => ({
      url: `${appUrl}${hrefFor(p.slug)}`,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
  ];
}
