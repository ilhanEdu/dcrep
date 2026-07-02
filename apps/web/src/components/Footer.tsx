import { inviteUrl } from '@/lib/discord';
import { inviteHref } from '@/lib/waitlist';

const links = (addHref: string): { heading: string; items: { label: string; href: string }[] }[] => [
  {
    heading: 'Product',
    items: [
      { label: 'How it works', href: '/docs/scoring' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'For crypto communities', href: '/crypto' },
      { label: 'Add to Discord', href: addHref },
    ],
  },
  {
    heading: 'Docs',
    items: [
      { label: 'Introduction', href: '/docs' },
      { label: 'Slash commands', href: '/docs/commands' },
      { label: 'Fairness', href: '/docs/fairness' },
    ],
  },
  {
    heading: 'Account',
    items: [
      { label: 'Sign in', href: '/login' },
      { label: 'Dashboard', href: '/dashboard' },
      { label: 'Privacy', href: '/docs/privacy' },
    ],
  },
];

export function Footer() {
  const LINKS = links(inviteHref(inviteUrl()));
  return (
    <footer style={{ borderTop: '1px solid var(--border)', marginTop: 40 }}>
      <div className="section-tight" style={{ display: 'grid', gridTemplateColumns: '1.4fr repeat(3, 1fr)', gap: 32, paddingBottom: 28 }}>
        <div>
          <a href="/" className="brand" style={{ display: 'inline-flex', alignItems: 'center', gap: 9, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="dcRep" width={22} height={22} style={{ borderRadius: 7, display: 'block' }} />
            dcRep
          </a>
          <p style={{ color: 'var(--text-3)', fontSize: 13, marginTop: 12, maxWidth: 240, lineHeight: 1.55 }}>
            Reputation that rewards contribution quality — not message volume.
          </p>
        </div>
        {LINKS.map((col) => (
          <div key={col.heading}>
            <div className="eyebrow" style={{ marginBottom: 12 }}>{col.heading}</div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 9 }}>
              {col.items.map((it) => (
                <li key={it.label}>
                  <a href={it.href} style={{ fontSize: 13.5, color: 'var(--text-2)' }} className="footer-link">{it.label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="section-tight" style={{ paddingTop: 0, paddingBottom: 32, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', borderTop: '1px solid var(--border)', marginTop: 0 }}>
        <span style={{ fontSize: 12.5, color: 'var(--text-3)' }}>© {new Date().getFullYear()} dcRep</span>
        <div className="spectrum-line" style={{ width: 120, opacity: 0.7 }} />
      </div>
    </footer>
  );
}
