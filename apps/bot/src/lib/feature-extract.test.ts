import { describe, expect, it } from 'vitest';
import { extractFeatures } from './feature-extract.js';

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
