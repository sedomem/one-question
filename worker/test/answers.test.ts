import { describe, it, expect } from 'vitest';
import { adminAnswerRow, ADMIN_ANSWER_PAGE } from '../src/lib/answers';

describe('adminAnswerRow', () => {
  const full = {
    questionId: '2026-12-16', uid: 'SECRETUID', nickname: 'Ayse', country: 'TR', city: 'Istanbul',
    gender: 'female', ageGroup: '25-34', optionId: 'b', comment: 'merhaba', likes: 3, status: 'visible',
    lang: 'tr', moderation: { flagged: true, reason: 'x' }, createdAt: '2026-12-16T08:00:00Z', email: 'a@b.c',
  };
  it('exposes only whitelisted fields (no uid, gender, age, email)', () => {
    const r = adminAnswerRow({ id: '2026-12-16_SECRETUID', data: full });
    expect(Object.keys(r).sort()).toEqual(['city', 'comment', 'country', 'createdAt', 'flagged', 'id', 'lang', 'likes', 'nickname', 'optionId', 'status'].sort());
    expect(JSON.stringify(r)).not.toContain('female');
    expect(JSON.stringify(r)).not.toContain('a@b.c');
    expect(r.flagged).toBe(true);
  });
  it('is defensive about missing or wrong-typed fields', () => {
    const r = adminAnswerRow({ id: 'x', data: { nickname: 5, likes: 'n', comment: null } });
    expect(r).toMatchObject({ nickname: null, comment: null, likes: 0, status: 'visible', flagged: false, optionId: null });
  });
  it('has a sane page size', () => { expect(ADMIN_ANSWER_PAGE).toBe(100); });
});
