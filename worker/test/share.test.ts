import { describe, it, expect } from 'vitest';
import { buildPlayUrl, cleanUtm, escapeHtml, escapeXml, wrapText, isAndroidUA, renderShareHtml, renderShareSvg } from '../src/lib/share';

const base = { day: '2026-12-08', question: 'Hayat <b>"kısa"</b> & tatlı mı?', lang: 'tr' as const, origin: 'https://x.dev', android: false };
describe('share', () => {
  it('escapes html/xml', () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
    expect(escapeXml('a\u0001<b>')).toBe('a&lt;b&gt;');
  });
  it('wraps to max lines with ellipsis', () => {
    const l = wrapText('bir iki üç dört beş altı yedi sekiz dokuz on onbir oniki onüç ondört onbeş', 12, 3);
    expect(l.length).toBe(3);
    expect(l.every((x) => x.length <= 12)).toBe(true);
    expect(l[2].endsWith('…')).toBe(true);
    expect(wrapText('kısa soru', 30, 3)).toEqual(['kısa soru']);
    expect(wrapText('x'.repeat(50), 10, 3)[0].length).toBe(10);
  });
  it('detects android', () => {
    expect(isAndroidUA('Mozilla/5.0 (Linux; Android 14)')).toBe(true);
    expect(isAndroidUA('iPhone')).toBe(false);
    expect(isAndroidUA(undefined)).toBe(false);
  });
  it('html escapes question and has OG tags + play referrer', () => {
    const h = renderShareHtml(base);
    expect(h).not.toContain('<b>');
    expect(h).toContain('&lt;b&gt;');
    expect(h).toContain('property="og:title" content="One Question – Günün Sorusu"');
    expect(h).toContain('name="twitter:card"');
    expect(h).toContain('/s/og.png');
    expect(h).toContain('referrer=utm_source%3Dshare');
    expect(h).not.toContain('apps.apple.com');
  });
  it('play url carries sanitized utm referrer', () => {
    expect(buildPlayUrl()).toContain('&referrer=utm_source%3Dshare');
    expect(buildPlayUrl({ source: 'google', medium: 'cpc', campaign: 'launch_tr' })).toContain('referrer=utm_source%3Dgoogle%26utm_medium%3Dcpc%26utm_campaign%3Dlaunch_tr');
    expect(cleanUtm('A&b=c<x>')).toBe('abcx');
    expect(cleanUtm('x'.repeat(99))!.length).toBe(40);
    expect(buildPlayUrl({ source: '&evil=1' })).not.toContain('&evil');
    const h = renderShareHtml({ ...base, utm: { source: 'ig', medium: 'reels' } });
    expect(h).toContain('referrer=utm_source%3Dig%26utm_medium%3Dreels');
  });
  it('app store button only with https url; en lang', () => {
    expect(renderShareHtml({ ...base, appStoreUrl: 'https://apps.apple.com/app/id1' })).toContain('apps.apple.com');
    expect(renderShareHtml({ ...base, appStoreUrl: 'javascript:alert(1)' })).not.toContain('javascript:');
    const en = renderShareHtml({ ...base, lang: 'en', android: true });
    expect(en).toContain('Question of the Day');
    expect(en).toContain('?lang=en');
    expect(en).toContain('class="btn primary"');
  });
  it('svg is escaped and max 3 question lines', () => {
    const s = renderShareSvg('<script>alert(1)</script> & ' + 'uzun kelime '.repeat(30), 'tr');
    expect(s).not.toContain('<script>');
    expect(s).toContain('width="1200"');
    expect((s.match(/font-size="60"/g) ?? []).length).toBeLessThanOrEqual(3);
  });
});
