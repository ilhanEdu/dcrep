'use client';

/**
 * Hero video — a Remotion-rendered loop of how scoring works.
 *
 * The animation is pre-rendered to a static file by apps/video and served from
 * /public. Deliberately NOT @remotion/player: the Player would add roughly as
 * much JavaScript as the entire landing page currently ships, and run React
 * reconciliation every frame, to show something that never changes.
 *
 * Accessibility and performance posture:
 *  - `prefers-reduced-motion` gets the poster image only, and the video is
 *    never even fetched. Checked before first paint via a layout effect so
 *    there's no flash of moving content.
 *  - `poster` + a fixed aspect-ratio box mean zero layout shift.
 *  - muted + playsInline + autoPlay is the only combination browsers will
 *    autoplay on mobile; without `playsInline` iOS opens it fullscreen.
 *  - Decorative, so aria-hidden — the surrounding copy already states the
 *    claim, and a screen reader announcing a silent loop is noise.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Matches the composition's 1200×1000 so the reserved box is exact. */
const ASPECT = '6 / 5';

const WEBM = '/hero/hero.webm';
const MP4 = '/hero/hero.mp4';

// useLayoutEffect warns during SSR; the check must still run before paint.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Pick a source up front instead of using <source> children.
 *
 * Two reasons, both load-bearing:
 *  1. <source> fallback only fires for load/type failures, never for a *decode*
 *     failure — so a browser that accepts the type but can't decode the stream
 *     shows a permanently black box with no fallback.
 *  2. Chromium fails to decode this VP9 file specifically when <source> is
 *     combined with autoplay + preload="metadata" (verified: identical file and
 *     attributes succeed when `src` is assigned directly).
 */
function preferredSource(): string {
  if (typeof document === 'undefined') return MP4;
  const probe = document.createElement('video');
  // VP9 is ~half the bytes of the H.264 fallback, so prefer it when solid.
  return probe.canPlayType('video/webm; codecs="vp9"') === 'probably' ? WEBM : MP4;
}

export function HeroVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  /** Both codecs failed — fall back to the poster rather than a black box. */
  const [failed, setFailed] = useState(false);

  useIsomorphicLayoutEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduceMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduceMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Resolve the source only after we know motion is wanted, so a
  // reduced-motion visitor never fetches the video at all.
  useEffect(() => {
    if (reduceMotion) return;
    setSrc(preferredSource());
  }, [reduceMotion]);

  const onError = () => {
    // VP9 decode failed on a browser that claimed to support it — retry H.264
    // once, then give up and leave the poster in place.
    if (src === WEBM) setSrc(MP4);
    else setFailed(true);
  };

  useEffect(() => {
    const el = videoRef.current;
    if (!el || reduceMotion || !src) return;

    // Don't burn CPU or battery animating something that's scrolled away.
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.isIntersecting) void el.play().catch(() => {});
        else el.pause();
      },
      { threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduceMotion, src]);

  const showPosterOnly = reduceMotion || failed || !src;

  return (
    <div
      className="hero-video"
      style={{ aspectRatio: ASPECT }}
      aria-hidden="true"
    >
      {showPosterOnly ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/hero/hero-poster.jpg"
          alt=""
          width={1200}
          height={1000}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <video
          ref={videoRef}
          key={src}
          src={src}
          poster="/hero/hero-poster.jpg"
          width={1200}
          height={1000}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          onError={onError}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      )}
    </div>
  );
}
