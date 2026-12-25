import { expect, it } from 'vitest';

import { featuresEn, featuresTr } from '../src/i18n/ns-features';
import { fill } from '../src/lib/fill';

it('fills and picks the singular', () => {
  expect(fill('{n} {n|answer|answers}', { n: 1 })).toBe('1 answer');
  expect(fill('{n} {n|answer|answers}', { n: 3 })).toBe('3 answers');
  expect(fill('a {x}')).toBe('a {x}');
});

it('an option with its own quotation marks is not quoted twice', () => {
  expect(fill(featuresTr.weekRarest, { pick: '“Yanında huzurluyum”' })).toBe('Bu hafta en az seçilen cevabın: “Yanında huzurluyum”');
  expect(fill(featuresEn.weekRarest, { pick: '"I trust you"' })).toBe('Your rarest pick this week: "I trust you"');
  expect(fill('My answer: "{option}".', { option: 'Say "OK, have it your way"' })).toBe('My answer: Say "OK, have it your way".');
  expect(fill('My answer: "{option}".', { option: 'Let it go' })).toBe('My answer: "Let it go".');
});
