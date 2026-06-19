import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'dcRep — a reputation layer for Discord',
  description: 'Reputation that rewards contribution quality, not message volume.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
