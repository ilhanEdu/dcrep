'use client';

/**
 * Site-wide consistent emoji.
 *
 * Native emoji render with whatever font the visitor's OS ships — Apple,
 * Windows, and Android all look different, and none match our illustrated
 * style. This provider replaces every emoji on the page (and anything React
 * renders later) with Twemoji SVGs, so all visitors see the exact same flat
 * 2D set everywhere. Sizing comes from the `img.emoji` rule in globals.css.
 */

import { useEffect } from 'react';
import twemoji from '@twemoji/api';

// Pinned asset version so the artwork never shifts under us.
const TWEMOJI_OPTS = {
  base: 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/',
  folder: 'svg',
  ext: '.svg',
} as const;

export function TwemojiProvider() {
  useEffect(() => {
    let scheduled = false;
    const parse = () => {
      scheduled = false;
      try {
        twemoji.parse(document.body, TWEMOJI_OPTS);
      } catch {
        /* never break the page over an emoji */
      }
    };

    parse(); // initial pass, after hydration

    // Re-parse when React (or anything else) adds new text — debounced to one
    // pass per frame. Twemoji skips already-converted <img> nodes, so repeat
    // parses are cheap and idempotent.
    const isOwnEmoji = (n: Node) =>
      n instanceof HTMLImageElement && n.classList.contains('emoji');
    const observer = new MutationObserver((records) => {
      // Ignore mutation storms caused purely by our own injected images.
      const relevant = records.some(
        (r) =>
          r.type === 'characterData' ||
          [...r.addedNodes].some((n) => !isOwnEmoji(n)),
      );
      if (!relevant || scheduled) return;
      scheduled = true;
      requestAnimationFrame(parse);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    return () => observer.disconnect();
  }, []);

  return null;
}
