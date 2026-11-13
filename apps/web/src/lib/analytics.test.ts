import { beforeAll, describe, expect, it } from 'vitest';
import {
  deviceClass,
  geoCountry,
  isBot,
  normalizePath,
  referrerHost,
  sessionKey,
  visitorHash,
} from './analytics';

beforeAll(() => {
  process.env.ANALYTICS_SALT = 'test-salt-not-a-real-secret';
});

describe('normalizePath', () => {
  it('collapses identifier-bearing routes to their pattern', () => {
    // The point of this is privacy, not tidiness: a raw Discord user id in the
    // analytics table is a durable personal identifier in the one table built
    // specifically to hold none.
    expect(normalizePath('/u/123456789012345678')).toBe('/u/[userId]');
    expect(normalizePath('/s/abc-def')).toBe('/s/[serverId]');
    expect(normalizePath('/s/abc-def/leaderboard')).toBe('/s/[serverId]/leaderboard');
    expect(normalizePath('/setup/abc-def')).toBe('/setup/[serverId]');
    expect(normalizePath('/dashboard/abc-def')).toBe('/dashboard/[serverId]');
    expect(normalizePath('/dashboard/abc-def/mod')).toBe('/dashboard/[serverId]/mod');
  });

  it('leaves static routes alone', () => {
    expect(normalizePath('/pricing')).toBe('/pricing');
    expect(normalizePath('/docs/scoring')).toBe('/docs/scoring');
    expect(normalizePath('/')).toBe('/');
  });

  it('drops query strings and fragments', () => {
    // Query strings routinely carry campaign tags and occasionally carry
    // personal data; neither belongs in the stored path.
    expect(normalizePath('/pricing?utm_source=x&email=a@b.com')).toBe('/pricing');
    expect(normalizePath('/docs#section')).toBe('/docs');
  });

  it('normalizes trailing slashes so one page is one row', () => {
    expect(normalizePath('/pricing/')).toBe('/pricing');
    expect(normalizePath('/')).toBe('/');
  });

  it('falls back to root rather than throwing on junk input', () => {
    expect(normalizePath('not a url')).toBe('/');
    expect(normalizePath('')).toBe('/');
  });
});

describe('visitorHash', () => {
  it('is stable for the same visitor within a day', () => {
    expect(visitorHash('1.2.3.4', 'Mozilla/5.0')).toBe(visitorHash('1.2.3.4', 'Mozilla/5.0'));
  });

  it('separates different IPs and different user agents', () => {
    expect(visitorHash('1.2.3.4', 'Mozilla/5.0')).not.toBe(visitorHash('5.6.7.8', 'Mozilla/5.0'));
    expect(visitorHash('1.2.3.4', 'Mozilla/5.0')).not.toBe(visitorHash('1.2.3.4', 'Safari/1'));
  });

  it('never returns the raw IP in the digest', () => {
    expect(visitorHash('1.2.3.4', 'Mozilla/5.0')).not.toContain('1.2.3.4');
  });

  it('changes when the salt changes, so it cannot be brute-forced without it', () => {
    const before = visitorHash('1.2.3.4', 'Mozilla/5.0');
    process.env.ANALYTICS_SALT = 'a-different-salt';
    const after = visitorHash('1.2.3.4', 'Mozilla/5.0');
    process.env.ANALYTICS_SALT = 'test-salt-not-a-real-secret';
    expect(after).not.toBe(before);
  });
});

describe('sessionKey', () => {
  it('groups one visitor consistently within a window', () => {
    const v = visitorHash('1.2.3.4', 'Mozilla/5.0');
    expect(sessionKey(v)).toBe(sessionKey(v));
  });

  it('separates different visitors', () => {
    expect(sessionKey(visitorHash('1.2.3.4', 'ua'))).not.toBe(
      sessionKey(visitorHash('5.6.7.8', 'ua')),
    );
  });
});

describe('isBot', () => {
  it('rejects crawlers and link unfurlers', () => {
    // Posting a link in Discord or Slack fires a burst of unfurl requests. Left
    // unfiltered those read as a traffic spike that never happened.
    expect(isBot('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(isBot('Discordbot/2.0')).toBe(true);
    expect(isBot('Slackbot-LinkExpanding 1.0')).toBe(true);
    expect(isBot('curl/8.7.1')).toBe(true);
    expect(isBot('facebookexternalhit/1.1')).toBe(true);
  });

  it('accepts real browsers', () => {
    expect(
      isBot('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36'),
    ).toBe(false);
    expect(isBot('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Safari/604.1')).toBe(
      false,
    );
  });
});

describe('deviceClass', () => {
  it('classifies phones, tablets and desktops', () => {
    expect(deviceClass('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148')).toBe('mobile');
    expect(deviceClass('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe('tablet');
    expect(deviceClass('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120')).toBe('desktop');
  });

  it('treats Android without "mobile" as a tablet', () => {
    expect(deviceClass('Mozilla/5.0 (Linux; Android 13; SM-X700) Chrome/120 Safari/537.36')).toBe('tablet');
    expect(deviceClass('Mozilla/5.0 (Linux; Android 13; Pixel 7) Mobile Safari/537.36')).toBe('mobile');
  });
});

describe('referrerHost', () => {
  it('keeps the host and discards the rest of the URL', () => {
    // The full referring URL can carry search terms or private path segments.
    expect(referrerHost('https://www.google.com/search?q=secret+thing', 'dcrep.xyz')).toBe('google.com');
    expect(referrerHost('https://news.ycombinator.com/item?id=1', 'dcrep.xyz')).toBe('news.ycombinator.com');
  });

  it('treats self-referrals as direct so internal nav is not a traffic source', () => {
    expect(referrerHost('https://dcrep.xyz/pricing', 'dcrep.xyz')).toBeNull();
    expect(referrerHost('https://www.dcrep.xyz/pricing', 'dcrep.xyz')).toBeNull();
  });

  it('returns null for missing or malformed referrers', () => {
    expect(referrerHost(null, 'dcrep.xyz')).toBeNull();
    expect(referrerHost('not-a-url', 'dcrep.xyz')).toBeNull();
  });
});

describe('geoCountry', () => {
  it('reads either CDN geo header', () => {
    expect(geoCountry(new Headers({ 'cloudfront-viewer-country': 'in' }))).toBe('IN');
    expect(geoCountry(new Headers({ 'x-vercel-ip-country': 'US' }))).toBe('US');
  });

  it('rejects anything that is not a two-letter code', () => {
    expect(geoCountry(new Headers({ 'cloudfront-viewer-country': 'INDIA' }))).toBeNull();
    expect(geoCountry(new Headers())).toBeNull();
  });
});
