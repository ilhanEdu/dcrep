'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { DOCS_NAV, hrefFor } from './nav';

/**
 * GitBook-style left nav. Always visible as a fixed sidebar on desktop; on
 * mobile it collapses behind a "Documentation menu" button (CSS-driven via the
 * `open` class). Plain state toggle — avoids <details>/content-visibility quirks.
 */
export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <aside className="docs-sidebar">
      <button
        type="button"
        className="docs-nav-toggle"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        Documentation menu
        <span aria-hidden>{open ? '▴' : '▾'}</span>
      </button>

      <nav className={`docs-nav-body${open ? ' open' : ''}`}>
        {DOCS_NAV.map((group) => (
          <div className="docs-nav-group" key={group.group}>
            <span className="eyebrow">{group.group}</span>
            {group.pages.map((page) => {
              const href = hrefFor(page.slug);
              const active = pathname === href;
              return (
                <a
                  key={href}
                  href={href}
                  className="docs-nav-link"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  {page.title}
                </a>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}
