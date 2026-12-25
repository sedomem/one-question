import { describe, expect, it } from 'vitest';

import seed from '../../infra/seed-questions.json';
import { categoryKey, categoryLabel, groupCategories } from '../src/lib/categories';

/** admin/index.html CATS, plus the value the admin sets on questions made from suggestions. */
const ADMIN = ['Genel', 'Toplum', 'Aşk & İlişkiler', 'Yemek', 'Seyahat', 'Teknoloji', 'Para', 'Spor', 'Etik', 'Eğlence', 'Hayat', 'Öneri'];

describe('categories', () => {
  it('knows every seed and admin category', () => {
    const seeds = JSON.stringify(seed).match(/"category":"[^"]+"/g)!.map((s) => s.slice(12, -1));
    expect(seeds.length).toBeGreaterThan(0);
    for (const c of [...seeds, ...ADMIN]) expect(categoryKey(c), c).toMatch(/^[a-z]+$/);
  });
  it('maps both spellings to one key, ignoring case and accents', () => {
    expect(categoryKey('food')).toBe(categoryKey('Yemek'));
    expect(categoryKey(' TECH ')).toBe(categoryKey('teknoloji'));
    expect(categoryKey('relationships')).toBe(categoryKey('AŞK & İLİŞKİLER'));
    expect(categoryKey('lifestyle')).toBe(categoryKey('Hayat'));
  });
  it('labels in both languages and keeps unknown values', () => {
    expect(categoryLabel('food', 'tr')).toBe('Yemek');
    expect(categoryLabel('Yemek', 'en')).toBe('Food');
    expect(categoryLabel('Uzay', 'en')).toBe('Uzay');
    expect(categoryKey('  ')).toBeUndefined();
    expect(categoryKey(undefined)).toBeUndefined();
  });
  it('merges counts', () => {
    const items = [{ name: 'travel', count: 3 }, { name: 'food', count: 2 }, { name: 'Yemek', count: 2 }, { name: 'Uzay', count: 1 }];
    expect(groupCategories(items, 'tr')).toEqual([{ name: 'Yemek', count: 4 }, { name: 'Seyahat', count: 3 }, { name: 'Uzay', count: 1 }]);
  });
});
