// Creates minimal placeholders for bundled static files ONLY if missing (never overwrites).
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../..');
const files = {
  'admin/index.html': '<!doctype html><meta charset="utf-8"><title>One Question Admin</title><p>Admin panel not built yet.</p>',
  'store/legal/privacy.html': '<!doctype html><meta charset="utf-8"><title>Privacy Policy</title><h1>Privacy Policy</h1>',
  'store/legal/terms.html': '<!doctype html><meta charset="utf-8"><title>Terms of Use</title><h1>Terms of Use</h1>',
  'store/legal/delete-account.html': '<!doctype html><meta charset="utf-8"><title>Delete Account</title><h1>Delete your account</h1>',
  'store/app-ads.txt': '# app-ads.txt placeholder\n',
};
for (const [rel, body] of Object.entries(files)) {
  const p = resolve(root, rel);
  if (existsSync(p)) continue;
  mkdirSync(dirname(p), { recursive: true });
  try { writeFileSync(p, body, { flag: 'wx' }); console.log('placeholder created:', rel); } catch {}
}
