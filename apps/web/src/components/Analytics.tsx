'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/**
 * First-party pageview + conversion tracking.
 *
 * Sends to /api/track, which derives everything identifying (visitor hash,
 * country) server-side. This component knowingly sends only the path, the
 * referrer, and UTM tags.
 *
 * Deliberately not using `useSearchParams`: reading it here would opt every
 * page that renders the root layout into dynamic rendering (or force a Suspense
 * boundary around the whole app). `window.location.search` gets the same values
 * in a client effect with none of that.
 */

type Kind = 'pageview' | 'invite_click' | 'cta_click';

function send(kind: Kind, path: string): void {
  const params = new URLSearchParams(window.location.search);
  const payload = JSON.stringify({
    kind,
    path,
    referrer: document.referrer || null,
    utmSource: params.get('utm_source'),
    utmMedium: params.get('utm_medium'),
    utmCampaign: params.get('utm_campaign'),
  });

  // sendBeacon survives the page unloading, which is exactly the case for an
  // outbound invite click — a plain fetch is cancelled mid-flight when the
  // browser navigates away, so those conversions would go uncounted.
  if (navigator.sendBeacon) {
    navigator.sendBeacon('/api/track', new Blob([payload], { type: 'application/json' }));
    return;
  }
  void fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}

export function Analytics() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || lastPath.current === pathname) return;
    lastPath.current = pathname;
    send('pageview', pathname);
  }, [pathname]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const anchor = (e.target as HTMLElement | null)?.closest?.('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;

      const href = anchor.getAttribute('href') ?? '';
      // The one conversion that matters at the top of the funnel: clicking
      // through to add the bot to a server.
      if (href.includes('discord.com/oauth2/authorize')) {
        send('invite_click', window.location.pathname);
        return;
      }
      if (anchor.dataset.track === 'cta') {
        send('cta_click', window.location.pathname);
      }
    }

    // Capture phase: a handler on the anchor itself may stop propagation, and
    // an unrecorded conversion is worse than a duplicate one.
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, []);

  return null;
}
