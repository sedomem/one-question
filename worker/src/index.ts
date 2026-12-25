import { KORTBUL_LOGO_BASE64 } from './lib/sponsorlogo';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { AppEnv, Env } from './env';
import { ApiError } from './lib/util';
import appRoutes from './routes/app';
import adminRoutes from './routes/admin';
import shareRoutes from './routes/share';
import friendRoutes from './routes/friend';
import { scheduled } from './cron';
import adminHtml from '../../admin/index.html';
import privacyHtml from '../../store/legal/privacy.html';
import termsHtml from '../../store/legal/terms.html';
import deleteHtml from '../../store/legal/delete-account.html';
import appAds from '../../store/app-ads.txt';

const app = new Hono<AppEnv>();

app.use('*', cors({ origin: '*', allowHeaders: ['Authorization', 'Content-Type'], allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'], maxAge: 86400 }));

const html = (body: string, cache = 300, extra: Record<string, string> = {}) => () =>
  new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': `public, max-age=${cache}`, ...extra } });
app.get('/', html(adminHtml, 0, { 'x-frame-options': 'DENY', 'content-security-policy': "frame-ancestors 'none'" }));
app.get('/legal/privacy', html(privacyHtml));
app.get('/legal/terms', html(termsHtml));
app.get('/legal/delete-account', html(deleteHtml));
app.get('/app-ads.txt', () => new Response(appAds, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } }));
let kortbulLogo: Uint8Array | null = null;
app.get('/assets/sponsor/kortbul.png', () => {
  kortbulLogo ??= Uint8Array.from(atob(KORTBUL_LOGO_BASE64), (ch) => ch.charCodeAt(0));
  return new Response(kortbulLogo, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' } });
});
app.get('/health', (c) => c.json({ ok: true, time: new Date().toISOString() }));

app.route('/', shareRoutes);
app.route('/', friendRoutes); // before appRoutes: its /v1 sub-app would authenticate again
app.route('/', appRoutes);
app.route('/admin', adminRoutes);

app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }, 404));
app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ error: { code: err.code, message: err.message } }, err.status as any);
  console.error('unhandled', err.stack || err);
  return c.json({ error: { code: 'INTERNAL', message: 'Internal error' } }, 500);
});

export default {
  fetch: app.fetch,
  scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(scheduled(event.cron, env, new Date(event.scheduledTime)));
  },
} satisfies ExportedHandler<Env>;
