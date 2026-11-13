import { describe, expect, it } from 'vitest';
import { extractCrossReferences, extractFeatures } from './feature-extract.js';

describe('extractFeatures', () => {
  it('detects code blocks and links', () => {
    const f = extractFeatures({ content: 'Fix:\n```js\nretry()\n```\nsee https://docs.example.com' });
    expect(f.hasCodeBlock).toBe(true);
    expect(f.linkCount).toBe(1);
  });

  it('detects numbered steps and lists', () => {
    const f = extractFeatures({ content: '1. install\n2. configure\n3. run' });
    expect(f.hasSteps).toBe(true);
    expect(f.hasList).toBe(true);
  });

  it('flags questions', () => {
    expect(extractFeatures({ content: 'How do I deploy this?' }).isQuestion).toBe(true);
    expect(extractFeatures({ content: 'gm' }).isQuestion).toBe(false);
  });

  it('measures trimmed length', () => {
    expect(extractFeatures({ content: '   hello   ' }).length).toBe(5);
  });
});

describe('extractCrossReferences', () => {
  const link = (g: string, c: string, m: string) => `https://discord.com/channels/${g}/${c}/${m}`;

  it('returns linked message ids from other channels of the same guild', () => {
    const text = `see ${link('1', '20', '300')} and ${link('1', '21', '301')}`;
    expect(extractCrossReferences(text, '1', '10')).toEqual(['300', '301']);
  });

  it('ignores same-channel links, other guilds, and repeats', () => {
    const text = [link('1', '10', '300'), link('2', '20', '301'), link('1', '20', '302'), link('1', '20', '302')].join(' ');
    expect(extractCrossReferences(text, '1', '10')).toEqual(['302']);
  });

  it('caps how many messages one message can credit', () => {
    const text = [1, 2, 3, 4, 5].map((n) => link('1', '20', String(n))).join(' ');
    expect(extractCrossReferences(text, '1', '10')).toHaveLength(3);
  });
});
