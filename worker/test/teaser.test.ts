import { describe, it, expect } from 'vitest';
import { resultTeaser } from '../src/lib/teaser';

const q = { options: [{ id: 'a', tr: 'Evet', en: 'Yes' }, { id: 'b', tr: 'Hayır', en: 'No' }] };
describe('resultTeaser', () => {
  it('formats TR and EN with rounded top share', () => {
    const st = { byOption: { a: 61, b: 39 } };
    expect(resultTeaser(q, st, 'tr')).toBe('Dün dünya %61 "Evet" dedi. Bugün ne olacak?');
    expect(resultTeaser(q, st, 'en')).toBe('Yesterday the world said 61% "Yes". What will today bring?');
  });
  it('returns null for open questions, missing stats or too few votes', () => {
    expect(resultTeaser({}, { byOption: { a: 50 } }, 'tr')).toBeNull();
    expect(resultTeaser(q, undefined, 'tr')).toBeNull();
    expect(resultTeaser(q, { byOption: { a: 5, b: 4 } }, 'tr')).toBeNull();
  });
  it('does not quote an option twice', () => {
    const own = { options: [{ id: 'a', tr: '“Sana güveniyorum”', en: '"I trust you"' }] };
    expect(resultTeaser(own, { byOption: { a: 30 } }, 'tr')).toBe('Dün dünya %100 “Sana güveniyorum” dedi. Bugün ne olacak?');
    expect(resultTeaser(own, { byOption: { a: 30 } }, 'en')).toBe('Yesterday the world said 100% "I trust you". What will today bring?');
  });
  it('clips long labels', () => {
    const long = { options: [{ id: 'a', tr: 'x'.repeat(80) }] };
    const r = resultTeaser(long, { byOption: { a: 30 } }, 'tr')!;
    expect(r).toContain('x'.repeat(39) + '…');
    expect(r).not.toContain('x'.repeat(41));
  });
});
