/**
 * Docs navigation — single source of truth for the sidebar order, the
 * prev/next pager, and per-page titles. Add a page here and it shows up
 * everywhere. Keep `slug` in sync with the folder under /docs.
 */

export interface DocPage {
  /** Path segment after /docs (empty string = the /docs index). */
  slug: string;
  title: string;
}

export interface DocGroup {
  group: string;
  pages: DocPage[];
}

export const DOCS_NAV: DocGroup[] = [
  {
    group: 'Getting started',
    pages: [
      { slug: '', title: 'Introduction' },
      { slug: 'quickstart', title: 'Add dcRep to your server' },
    ],
  },
  {
    group: 'How it works',
    pages: [
      { slug: 'scoring', title: 'How scoring works' },
      { slug: 'tiers', title: 'Tiers & decay' },
      { slug: 'archetypes', title: 'Archetypes & badges' },
      { slug: 'fairness', title: 'Fairness & anti-gaming' },
    ],
  },
  {
    group: 'Using dcRep',
    pages: [
      { slug: 'commands', title: 'Slash commands' },
      { slug: 'admin', title: 'For admins & mods' },
      { slug: 'privacy', title: 'Privacy & your data' },
    ],
  },
  {
    group: 'Reference',
    pages: [
      { slug: 'plans', title: 'Plans & limits' },
      { slug: 'faq', title: 'FAQ' },
    ],
  },
];

/** Flat, ordered list — used for the prev/next pager. */
export const DOCS_FLAT: DocPage[] = DOCS_NAV.flatMap((g) => g.pages);

export function hrefFor(slug: string): string {
  return slug ? `/docs/${slug}` : '/docs';
}

/** The page before/after a given slug in reading order. */
export function pagerFor(slug: string): { prev?: DocPage; next?: DocPage } {
  const i = DOCS_FLAT.findIndex((p) => p.slug === slug);
  if (i === -1) return {};
  return {
    prev: i > 0 ? DOCS_FLAT[i - 1] : undefined,
    next: i < DOCS_FLAT.length - 1 ? DOCS_FLAT[i + 1] : undefined,
  };
}
