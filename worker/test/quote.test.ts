import { describe, it, expect, vi, beforeEach } from 'vitest';

const ai = vi.hoisted(() => ({ out: '' }));
vi.mock('../src/lib/ai', async (orig) => ({ ...(await orig<typeof import('../src/lib/ai')>()), adminAI: vi.fn(async () => ai.out) }));

import { parseQuote, publicQuote, validateQuestion, ApiError } from '../src/lib/util';
import { generateDrafts } from '../src/routes/admin';
import type { Env } from '../src/env';

const env = {} as Env;
const base = { text: { tr: 'Sence insanı en çok ne mutlu eder?', en: 'What makes people happiest?' }, type: 'choice', options: [{ tr: 'Aile', en: 'Family' }, { tr: 'Huzur', en: 'Peace' }] };

describe('Günün Sözü: parseQuote / validateQuestion', () => {
  it('complete quote → original, unapproved by default', () =>
    expect(parseQuote({ tr: ' Mutluluk fark etmektir. ', en: 'Happiness is noticing.' })).toEqual({ tr: 'Mutluluk fark etmektir.', en: 'Happiness is noticing.', approved: false, type: 'original' }));
  it('approved flag kept only when true', () => {
    expect(parseQuote({ tr: 'a', en: 'b', approved: true })?.approved).toBe(true);
    expect(parseQuote({ tr: 'a', en: 'b', approved: 'yes' })?.approved).toBe(false);
  });
  it('missing / partial / empty → undefined (no error)', () => {
    expect(parseQuote(undefined)).toBeUndefined();
    expect(parseQuote(null)).toBeUndefined();
    expect(parseQuote({ tr: 'sadece TR' })).toBeUndefined();
    expect(parseQuote({ tr: '   ', en: '  ' })).toBeUndefined();
  });
  it('too long → validation error', () => expect(() => parseQuote({ tr: 'x'.repeat(161), en: 'y' })).toThrow(ApiError));
  it('question without quote stays valid (old docs)', () => expect(validateQuestion(base).quote).toBeUndefined());
  it('question with quote', () => expect(validateQuestion({ ...base, quote: { tr: 'a', en: 'b', approved: true } }).quote).toEqual({ tr: 'a', en: 'b', approved: true, type: 'original' }));
});

describe('Günün Sözü: publicQuote', () => {
  it('approved → {tr,en} only', () => expect(publicQuote({ tr: 'a', en: 'b', approved: true, type: 'original' })).toEqual({ tr: 'a', en: 'b' }));
  it.each([[undefined], [null], ['text'], [{ tr: 'a', en: 'b', approved: false }], [{ tr: 'a', en: 'b' }], [{ tr: '', en: 'b', approved: true }], [{ tr: 1, en: 'b', approved: true }]])(
    'hidden for %j', (v) => expect(publicQuote(v)).toBeNull());
});

describe('Günün Sözü: generateDrafts (same AI call)', () => {
  beforeEach(() => { ai.out = ''; });
  it('each draft gets its own matching quote, approved by default', async () => {
    ai.out = JSON.stringify([
      { ...base, quote: { tr: 'Mutluluk fark edebildiklerimizde saklıdır.', en: 'Happiness lies in what we notice.' } },
      { ...base, text: { tr: 'Soru 2?', en: 'Q2?' }, quote: { tr: 'Söz 2', en: 'Quote 2' } },
      { ...base, text: { tr: 'Soru 3?', en: 'Q3?' }, quote: { tr: 'Söz 3', en: 'Quote 3' } },
    ]);
    const d = await generateDrafts(env, 3);
    expect(d).toHaveLength(3);
    expect(d.map((x) => [x.text.tr, x.quote?.tr])).toEqual([['Sence insanı en çok ne mutlu eder?', 'Mutluluk fark edebildiklerimizde saklıdır.'], ['Soru 2?', 'Söz 2'], ['Soru 3?', 'Söz 3']]);
    expect(d.every((x) => x.quote?.approved === true && x.status === 'draft')).toBe(true);
  });
  it('bad or missing quote never drops the question', async () => {
    ai.out = JSON.stringify([{ ...base, quote: { tr: 'x'.repeat(500), en: 'y' } }, { ...base }, { ...base, quote: { tr: 'yalnız TR' } }]);
    const d = await generateDrafts(env, 3);
    expect(d).toHaveLength(3);
    expect(d.every((x) => x.quote === undefined)).toBe(true);
  });
  it('approval is set by the server, not by the model output', async () => {
    ai.out = JSON.stringify([{ ...base, quote: { tr: 'a', en: 'b', approved: false } }]);
    expect((await generateDrafts(env, 1))[0].quote?.approved).toBe(true);
  });
});
