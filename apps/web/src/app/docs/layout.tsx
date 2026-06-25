import type { Metadata } from 'next';
import { Sidebar } from './Sidebar';

export const metadata: Metadata = {
  title: { default: 'Documentation', template: '%s · dcRep Docs' },
  description: 'How dcRep scores contribution quality on Discord — scoring, tiers, anti-gaming, commands, privacy, and plans.',
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="docs-shell">
      <Sidebar />
      <div className="docs-content">{children}</div>
    </div>
  );
}
