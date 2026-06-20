import type { MetadataRoute } from 'next';

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://dcrep.app';

export default function sitemap(): MetadataRoute.Sitemap {
  // Static marketing surfaces. Profile/leaderboard pages are per-entity and
  // discovered via links rather than enumerated here.
  return [
    { url: appUrl, changeFrequency: 'weekly', priority: 1 },
    { url: `${appUrl}/pricing`, changeFrequency: 'monthly', priority: 0.8 },
  ];
}
