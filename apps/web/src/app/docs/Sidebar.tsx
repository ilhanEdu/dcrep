'use client';

import { usePathname } from 'next/navigation';
import { DOCS_NAV, hrefFor } from './nav';

/** GitBook-style left nav. Highlights the active page by pathname. */
export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="docs-sidebar">
      <nav>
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
