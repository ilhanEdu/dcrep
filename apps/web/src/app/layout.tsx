import type { Metadata } from 'next';
import { Hanken_Grotesk, Space_Grotesk, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Analytics } from '@/components/Analytics';
import { Header } from '@/components/Header';
import { TwemojiProvider } from '@/components/Twemoji';
import { VoiceDock } from '@/components/VoiceDock';

const body = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const display = Space_Grotesk({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://dcrep.xyz';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: 'dcRep — a reputation layer for Discord',
    template: '%s · dcRep',
  },
  description: 'Reputation that rewards contribution quality, not message volume.',
  applicationName: 'dcRep',
  openGraph: {
    type: 'website',
    siteName: 'dcRep',
    title: 'dcRep — a reputation layer for Discord',
    description: 'Reputation that rewards contribution quality, not message volume.',
    url: appUrl,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'dcRep — a reputation layer for Discord',
    description: 'Reputation that rewards contribution quality, not message volume.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} ${mono.variable}`}>
      <head>
        {/* Without JS, scroll-reveal can't fire — show all content. */}
        <noscript>
          <style>{`.reveal{opacity:1 !important;transform:none !important}`}</style>
        </noscript>
      </head>
      <body>
        <Analytics />
        <TwemojiProvider />
        <Header />
        {children}
        {/* Layout-level so a call survives the agent navigating between pages. */}
        <VoiceDock />
      </body>
    </html>
  );
}
