import { describe, it, expect } from 'vitest';
import {
  computeStreak, liveStreak, ageGroup, sanitizeKey, cityKey, quoteSegment, statIncrements, validateProfile,
  validateQuestion, isDayId, addDays, extractJson, localTime, ApiError, parseImport,
  privacyStats, checkId, ANSWER_ID_RE, UID_RE,
} from '../src/lib/util';
import { encode, decode, encodeFields, decodeFields, Ts } from '../src/lib/fsvalue';
import { derToRawEcdsa, parseSsvQuery, b64ToBytes, bytesToB64url } from '../src/lib/crypto';
import { splitPath } from '../src/lib/firestore';

const T = '2026-12-08';
describe('streak', () => {
  it('first answer → 1', () => expect(computeStreak({ streak: 0, bestStreak: 0, freezes: 0 }, T)).toMatchObject({ streak: 1, bestStreak: 1, freezeUsed: false }));
  it('yesterday → +1', () => expect(computeStreak({ streak: 4, bestStreak: 4, lastAnswerDate: '2026-12-07', freezes: 0 }, T)).toMatchObject({ streak: 5, bestStreak: 5 }));
  it('1-day gap with freeze → consume freeze', () =>
    expect(computeStreak({ streak: 4, bestStreak: 9, lastAnswerDate: '2026-12-06', freezes: 2 }, T)).toMatchObject({ streak: 5, bestStreak: 9, freezes: 1, freezeUsed: true }));
  it('1-day gap without freeze → reset', () => expect(computeStreak({ streak: 4, bestStreak: 4, lastAnswerDate: '2026-12-06', freezes: 0 }, T).streak).toBe(1));
  it('2-day gap with freeze → reset, keep freezes', () =>
    expect(computeStreak({ streak: 4, bestStreak: 4, lastAnswerDate: '2026-12-05', freezes: 3 }, T)).toMatchObject({ streak: 1, freezes: 3 }));
  it('across month/year boundary', () => expect(computeStreak({ streak: 2, bestStreak: 2, lastAnswerDate: '2026-12-31', freezes: 0 }, '2027-01-01').streak).toBe(3));
  it('liveStreak', () => {
    expect(liveStreak({ streak: 3, bestStreak: 3, lastAnswerDate: '2026-12-07', freezes: 0 }, T)).toBe(3);
    expect(liveStreak({ streak: 3, bestStreak: 3, lastAnswerDate: '2026-12-05', freezes: 1 }, T)).toBe(0);
  });
});

describe('age group', () => {
  const now = new Date('2026-06-01T00:00:00Z');
  it.each([[2013, '13-17'], [2009, '13-17'], [2008, '18-24'], [2002, '18-24'], [2001, '25-34'], [1992, '25-34'], [1991, '35-44'], [1982, '35-44'], [1981, '45-54'], [1972, '45-54'], [1971, '55+'], [1930, '55+']])(
    '%i → %s', (y, g) => expect(ageGroup(y, now)).toBe(g));
  it('under 13 / missing → undefined', () => { expect(ageGroup(2015, now)).toBeUndefined(); expect(ageGroup(undefined, now)).toBeUndefined(); });
});

describe('stat keys', () => {
  it('strips . / ` \\ and trims', () => expect(sanitizeKey(' St. Louis/ MO`\\ ')).toBe('St Louis MO'));
  it('fallback and reserved', () => { expect(sanitizeKey('...')).toBe('Unknown'); expect(sanitizeKey('__name__')).toBe('name'); });
  it('city key', () => expect(cityKey('TR', 'İzmir')).toBe('TR|İzmir'));
  it('quotes non-identifiers', () => {
    expect(quoteSegment('total')).toBe('total');
    expect(quoteSegment('TR|Ankara')).toBe('`TR|Ankara`');
    expect(quoteSegment('18-24')).toBe('`18-24`');
    expect(quoteSegment('a`b\\c')).toBe('`a\\`b\\\\c`');
  });
  it('statIncrements', () => {
    expect(statIncrements({ optionId: 'b', country: 'tr', city: 'New York', gender: 'female', ageGroup: '18-24' })).toEqual([
      'total', 'byOption.b', 'byCountry.TR.total', 'byCountry.TR.b', 'byCity.`TR|New York`.total', 'byCity.`TR|New York`.b',
      'byGender.female.total', 'byGender.female.b', 'byAge.`18-24`.total', 'byAge.`18-24`.b',
    ]);
    expect(statIncrements({ country: 'US' })).toEqual(['total', 'byCountry.US.total']);
  });
  it('splitPath roundtrip', () => {
    expect(splitPath('byCity.`TR|New York`.total')).toEqual(['byCity', 'TR|New York', 'total']);
    expect(splitPath('a.`x\\`y`.b')).toEqual(['a', 'x`y', 'b']);
  });
});

describe('firestore values', () => {
  it('encodes', () => {
    expect(encode(5)).toEqual({ integerValue: '5' });
    expect(encode(1.5)).toEqual({ doubleValue: 1.5 });
    expect(encode('x')).toEqual({ stringValue: 'x' });
    expect(encode(null)).toEqual({ nullValue: null });
    expect(encode(true)).toEqual({ booleanValue: true });
    expect(encode(new Ts('2026-01-01T00:00:00.000Z'))).toEqual({ timestampValue: '2026-01-01T00:00:00.000Z' });
    expect(encode([1, 'a'])).toEqual({ arrayValue: { values: [{ integerValue: '1' }, { stringValue: 'a' }] } });
    expect(encodeFields({ a: undefined, b: { c: 1 } })).toEqual({ b: { mapValue: { fields: { c: { integerValue: '1' } } } } });
  });
  it('roundtrips', () => {
    const o = { s: 'x', n: 3, d: 2.5, b: false, z: null, arr: [1, { k: 'v' }], m: { 'TR|Ankara': { total: 2 } }, e: [] };
    expect(decodeFields(encodeFields(o))).toEqual(o);
    expect(decode({ timestampValue: '2026-01-01T00:00:00Z' })).toBe('2026-01-01T00:00:00Z');
    expect(decode({ mapValue: {} })).toEqual({});
    expect(decode({ arrayValue: {} })).toEqual([]);
  });
});

describe('validation', () => {
  const now = new Date('2026-06-01T00:00:00Z');
  it('accepts a good profile', () =>
    expect(validateProfile({ nickname: 'Şule_99', lang: 'tr', gender: 'female', birthYear: 2000, ageConfirmed: true }, now)).toMatchObject({ nickname: 'Şule_99', ageGroup: '25-34' }));
  it('rejects bad nickname', () => expect(() => validateProfile({ nickname: 'a b', lang: 'tr', ageConfirmed: true })).toThrow(ApiError));
  it('rejects short nickname', () => expect(() => validateProfile({ nickname: 'ab', lang: 'tr', ageConfirmed: true })).toThrow(/3-20/));
  it('requires age confirmation', () => expect(() => validateProfile({ nickname: 'abc', lang: 'tr' })).toThrow(/13/));
  it('rejects underage', () => {
    try { validateProfile({ nickname: 'abc', lang: 'en', birthYear: 2015, ageConfirmed: true }, now); throw new Error('no'); }
    catch (e) { expect((e as ApiError).code).toBe('UNDERAGE'); }
  });
  it('rejects bad gender/lang', () => {
    expect(() => validateProfile({ nickname: 'abc', lang: 'de', ageConfirmed: true })).toThrow(ApiError);
    expect(() => validateProfile({ nickname: 'abc', lang: 'en', gender: 'x', ageConfirmed: true })).toThrow(ApiError);
  });
  it('question: choice needs 2-4 options, ids normalized', () => {
    const q = validateQuestion({ text: { tr: 'Soru?', en: 'Q?' }, type: 'choice', options: [{ id: 'z', tr: 'E', en: 'Y' }, { tr: 'H', en: 'N' }] });
    expect(q.options!.map((o) => o.id)).toEqual(['a', 'b']);
    expect(q.status).toBe('draft');
    expect(() => validateQuestion({ text: { tr: 'a', en: 'b' }, type: 'choice', options: [{ tr: 'x', en: 'y' }] })).toThrow(/2-4/);
    expect(() => validateQuestion({ text: { tr: '', en: 'b' }, type: 'text' })).toThrow(ApiError);
  });
  it('day ids', () => {
    expect(isDayId('2026-02-28')).toBe(true);
    expect(isDayId('2026-02-30')).toBe(false);
    expect(isDayId('2026-2-1')).toBe(false);
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('extractJson', () => {
    expect(extractJson('Here:\n```json\n{"flagged":true,"reason":"x"}\n```')).toEqual({ flagged: true, reason: 'x' });
    expect(extractJson('[{"a":1}]')).toEqual([{ a: 1 }]);
  });
  it('localTime', () => {
    expect(localTime('Europe/Istanbul', new Date('2026-12-08T07:05:00Z'))).toEqual({ hour: 10, minute: 5 });
    expect(localTime('Asia/Kolkata', new Date('2026-12-08T04:30:00Z'))).toEqual({ hour: 10, minute: 0 });
    expect(localTime('Bad/Zone', new Date('2026-12-08T04:30:00Z'))).toEqual({ hour: 4, minute: 30 });
  });
});

// ---------- SSV ----------
function rawToDer(raw: Uint8Array): Uint8Array {
  const int = (b: Uint8Array) => {
    let i = 0;
    while (i < b.length - 1 && b[i] === 0) i++;
    let v = b.slice(i);
    if (v[0] & 0x80) v = Uint8Array.from([0, ...v]);
    return Uint8Array.from([0x02, v.length, ...v]);
  };
  const r = int(raw.slice(0, 32)), s = int(raw.slice(32));
  return Uint8Array.from([0x30, r.length + s.length, ...r, ...s]);
}

describe('AdMob SSV', () => {
  it('parses message up to &signature=', () => {
    const q = 'ad_network=5450213213286189855&ad_unit=1234&custom_data=suggest&reward_amount=1&reward_item=credit&timestamp=1700000000000&transaction_id=abc123&user_id=uid1&signature=MEUCIQ-_x&key_id=3335741209';
    const p = parseSsvQuery(q);
    expect(p.message).toBe(q.slice(0, q.indexOf('&signature=')));
    expect(p.signature).toBe('MEUCIQ-_x');
    expect(p.keyId).toBe('3335741209');
    expect(p.params.get('custom_data')).toBe('suggest');
    expect(() => parseSsvQuery('a=1&key_id=2')).toThrow();
  });
  it('ignores params appended after the signature', () => {
    const p = parseSsvQuery('custom_data=freeze&user_id=u1&signature=sig&key_id=1&user_id=evil&custom_data=suggest');
    expect(p.params.get('user_id')).toBe('u1');
    expect(p.params.getAll('custom_data')).toEqual(['freeze']);
  });
  it('DER → raw handles leading zero padding and short ints', () => {
    const raw = new Uint8Array(64);
    raw[0] = 0x80; raw[31] = 1; // r high bit set → DER needs 0x00 prefix
    raw[32] = 0; raw[33] = 0; raw[63] = 7; // s with leading zeros → shorter INTEGER
    expect(derToRawEcdsa(rawToDer(raw))).toEqual(raw);
    expect(() => derToRawEcdsa(Uint8Array.from([0x31, 0]))).toThrow();
  });
  it('verifies a real P-256 signature end-to-end', async () => {
    const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const msg = 'ad_network=1&ad_unit=2&custom_data=freeze&transaction_id=t1&user_id=u1';
    const raw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(msg)));
    const sig = bytesToB64url(rawToDer(raw));
    const spki = btoa(String.fromCharCode(...new Uint8Array((await crypto.subtle.exportKey('spki', kp.publicKey)) as ArrayBuffer)));
    const p = parseSsvQuery(`${msg}&signature=${sig}&key_id=1`);
    const pub = await crypto.subtle.importKey('spki', b64ToBytes(spki), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, derToRawEcdsa(b64ToBytes(p.signature)), new TextEncoder().encode(p.message));
    expect(ok).toBe(true);
    const bad = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, derToRawEcdsa(b64ToBytes(p.signature)), new TextEncoder().encode(p.message + 'x'));
    expect(bad).toBe(false);
  });
});

describe('parseImport', () => {
  const q = (date: string, extra: Record<string, unknown> = {}) => ({
    date, text: { tr: 'Soru?', en: 'Question?' }, type: 'choice', options: [{ tr: 'Evet', en: 'Yes' }, { tr: 'Hayır', en: 'No' }], ...extra,
  });
  it('accepts date or id, defaults overwrite=false', () => {
    const r = parseImport({ questions: [q('2026-12-20'), { ...q('x'), date: undefined, id: '2026-12-21' }] });
    expect(r.errors).toEqual([]);
    expect(r.items.map((i) => i.id)).toEqual(['2026-12-20', '2026-12-21']);
    expect(r.items[0].q.options?.map((o) => o.id)).toEqual(['a', 'b']);
    expect(r.overwrite).toBe(false);
  });
  it('reports invalid dates, duplicates and bad questions per item', () => {
    const r = parseImport({ questions: [q('2026-02-30'), q('2026-12-20'), q('2026-12-20'), q('2026-12-22', { options: [{ tr: 'a', en: 'a' }] })], overwrite: true });
    expect(r.errors.map((e) => [e.index, e.code])).toEqual([[0, 'INVALID_ID'], [2, 'DUPLICATE_DATE'], [3, 'INVALID_OPTIONS']]);
    expect(r.overwrite).toBe(true);
  });
  it('rejects empty / non-array / bad overwrite', () => {
    expect(() => parseImport({ questions: [] })).toThrow(ApiError);
    expect(() => parseImport({})).toThrow(ApiError);
    expect(() => parseImport({ questions: [q('2026-12-20')], overwrite: 'yes' })).toThrow(ApiError);
  });
});

describe('security helpers', () => {
  it('privacyStats drops city/gender/age buckets < 5, keeps the rest', () => {
    const s = privacyStats({ total: 9, byCountry: { TR: { total: 1 } }, byCity: { 'TR|A': { total: 4 }, 'TR|B': { total: 5 } }, byGender: { male: { total: 2 } }, byAge: { '18-24': { total: 7 } } });
    expect(s.byCity).toEqual({ 'TR|B': { total: 5 } });
    expect(s.byGender).toEqual({});
    expect(s.byAge).toEqual({ '18-24': { total: 7 } });
    expect(s.byCountry).toEqual({ TR: { total: 1 } });
  });
  it('checkId rejects path-like ids', () => {
    expect(checkId('2026-12-08_abcDEF123', ANSWER_ID_RE, 'answerId')).toBe('2026-12-08_abcDEF123');
    for (const bad of ['2026-12-08_a/../x', '../users/x', '', 'x'.repeat(129)]) expect(() => checkId(bad, UID_RE, 'uid')).toThrow(ApiError);
    expect(() => checkId('2026-12-08_a/b', ANSWER_ID_RE, 'answerId')).toThrow(ApiError);
  });
});
