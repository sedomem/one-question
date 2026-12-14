import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { isDayId } from '../lib/util';
import { fsOf, pickLang } from '../lib/domain';
import { OG_PNG_BASE64 } from '../lib/ogpng';
import { isAndroidUA, renderShareHtml, renderShareSvg } from '../lib/share';

const app = new Hono<AppEnv>();

// Only the question text of live/archived questions is exposed; never answers, comments or user data.
async function loadQuestion(c: { env: AppEnv['Bindings']; req: { param(k: string): string; query(k: string): string | undefined } }) {
  const day = c.req.param('day');
  const lang: 'tr' | 'en' = c.req.query('lang') === 'en' ? 'en' : 'tr';
  if (!isDayId(day)) return null;
  const q = await fsOf(c.env).get(`questions/${day}`);
  if (!q || (q.data.status !== 'live' && q.data.status !== 'archived')) return null;
  const text = pickLang(q.data.text, lang);
  if (!text) return null;
  return { day, lang, text };
}
const notFound = () => new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
const CACHE = 'public, max-age=300';

let ogPng: Uint8Array | null = null;
app.get('/s/og.png', () => {
  ogPng ??= Uint8Array.from(atob(OG_PNG_BASE64), (ch) => ch.charCodeAt(0));
  return new Response(ogPng, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' } });
});

app.get('/s/:day', async (c) => {
  const q = await loadQuestion(c);
  if (!q) return notFound();
  const body = renderShareHtml({
    day: q.day, question: q.text, lang: q.lang, origin: new URL(c.req.url).origin,
    android: isAndroidUA(c.req.header('user-agent')), appStoreUrl: (c.env as { APP_STORE_URL?: string }).APP_STORE_URL,
    utm: { source: c.req.query('utm_source'), medium: c.req.query('utm_medium'), campaign: c.req.query('utm_campaign'), content: c.req.query('utm_content') },
  });
  return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': CACHE, vary: 'User-Agent', 'x-content-type-options': 'nosniff' } });
});

app.get('/s/:day/og.svg', async (c) => {
  const q = await loadQuestion(c);
  if (!q) return notFound();
  return new Response(renderShareSvg(q.text, q.lang), { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': CACHE, 'x-content-type-options': 'nosniff' } });
});

export default app;
