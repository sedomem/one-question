import { Hono } from 'hono';
import type { AppEnv } from '../../src/env';
import { ApiError } from '../../src/lib/util';
import friendRoutes from '../../src/routes/friend';
import appRoutes from '../../src/routes/app';
import adminRoutes from '../../src/routes/admin';

/** Same mounting order as src/index.ts (which cannot be imported here: it bundles .html files). */
export const app = new Hono<AppEnv>();
app.route('/', friendRoutes);
app.route('/', appRoutes);
app.route('/admin', adminRoutes);
app.onError((e, c) => (e instanceof ApiError ? c.json({ error: { code: e.code, message: e.message } }, e.status as any) : c.json({ error: { code: 'INTERNAL', message: String(e.stack) } }, 500)));
