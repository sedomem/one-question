// Draws the exported app (build-ui.sh) and the web guess page with sample data: raw UI pictures at 3x. Usage: node capture.mjs [work dir]
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { question, SCENES } from './fixtures.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const tsx = require(process.env.TSX || '/opt/npm-tools/node_modules/tsx/dist/cjs/api/index.cjs');
const here = import.meta.dirname, repo = path.resolve(here, '../../../..');
const work = process.argv[2] || '/tmp/oq-shots', dist = path.join(work, 'app/dist'), out = path.join(work, 'raw');
mkdirSync(out, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json', '.css': 'text/css' };
const server = createServer((req, res) => {
  const p = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const file = existsSync(p) && path.extname(p) ? p : path.join(dist, 'index.html');
  res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
  res.end(readFileSync(file));
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const browser = await chromium.launch();
const SIZE = { ios: { width: 440, height: 956 }, play: { width: 412, height: 892 } };
/** Empty space where the phone's own bars would be; nothing of them is drawn. */
const INSETS = { ios: { top: 26, bottom: 30 }, play: { top: 22, bottom: 20 } };
const FONT = { ios: 'Inter', play: 'Roboto' };

async function open(platform, lang, sc, route = '/', height) {
  const ctx = await browser.newContext({
    viewport: { ...SIZE[platform], ...(height ? { height } : {}) }, deviceScaleFactor: 3, colorScheme: 'dark',
    locale: lang === 'tr' ? 'tr-TR' : 'en-US', timezoneId: lang === 'tr' ? 'Europe/Istanbul' : 'America/New_York',
  });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: INSETS[platform] });
  page.on('pageerror', (e) => console.error(platform, lang, route, e.message));
  await page.clock.setFixedTime(new Date(sc.now));
  await page.addInitScript(({ fx, storage }) => {
    window.__FX = fx;
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
  }, sc);
  await page.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.origin === base) return r.continue();
    const body = sc.api[u.pathname];
    return body ? r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }) : r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
  });
  await page.goto(base + route);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  await font(page, FONT[platform]);
  return page;
}
/** The app uses the system font: Roboto on Android; Inter stands in for the iOS one. */
const font = async (page, family) => {
  await page.evaluate((fam) => {
    // Two web-only differences: an absolute-fill svg does not fill its parent, and the switch thumb is teal instead of white.
    document.querySelectorAll('svg').forEach((e) => getComputedStyle(e).position === 'absolute' && Object.assign(e.style, { width: '100%', height: '100%' }));
    document.querySelectorAll('div').forEach((e) => getComputedStyle(e).backgroundColor === 'rgb(0, 150, 136)' && (e.style.backgroundColor = '#fff'));
    const set = () => document.querySelectorAll('*').forEach((e) => /apple-system|Segoe/.test(getComputedStyle(e).fontFamily) && (e.style.fontFamily = `${fam}, "Noto Color Emoji"`));
    set();
    new MutationObserver(set).observe(document.body, { childList: true, subtree: true });
  }, family);
  await page.addStyleTag({ content: `::-webkit-scrollbar{display:none}
    [role=tablist] *{overflow:visible!important} /* the web label box cuts descenders, phones do not */` });
  await page.waitForTimeout(200);
};
/** Innermost card (16 px corners) that contains the text. */
const card = async (page, text, radius = '16px') => {
  const h = await page.evaluateHandle(({ text, radius }) => {
    const hit = [...document.querySelectorAll('div,h1,h2,span')].filter((e) => !e.children.length && e.textContent.includes(text)).pop();
    let e = hit;
    while (e && getComputedStyle(e).borderTopLeftRadius !== radius) e = e.parentElement;
    return e;
  }, { text, radius });
  return h.asElement();
};
const save = (target, name) => target.screenshot({ path: path.join(out, name + '.png') });
const T = (lang, tr, en) => (lang === 'tr' ? tr : en);

const only = process.env.ONLY?.split(',');
const want = (s) => !only || only.includes(s);
for (const platform of ['ios', 'play']) {
  for (const lang of ['tr', 'en']) {
    const id = (n) => `${n}-${platform}-${lang}`;
    const run = async (name, fn) => { if (want(name)) await fn(SCENES[name](lang, platform)); };
    await run('tap', async (sc) => {
      const page = await open(platform, lang, sc);
      await page.getByText(question('2027-02-05').options[1][lang], { exact: true }).click();
      await page.waitForTimeout(700);
      await font(page, FONT[platform]);
      await save(page, id('tap'));
      const dot = await page.getByText('B', { exact: true }).evaluate((e) => { const r = e.parentElement.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      writeFileSync(path.join(out, id('tap') + '.json'), JSON.stringify(dot));
      await save(await card(page, question('2027-02-05').text[lang]), id('question-card'));
      await page.context().close();
    });
    await run('friend', async (sc) => {
      const page = await open(platform, lang, sc);
      const c = await card(page, T(lang, 'Beni ne kadar', 'How well do you'));
      await save(c, id('friend-card'));
      await c.evaluate((e) => { let s = e.parentElement; while (s.scrollHeight <= s.clientHeight + 4 || getComputedStyle(s).overflowY === 'visible') s = s.parentElement; s.scrollTop += e.getBoundingClientRect().top - 90; });
      await page.waitForTimeout(300);
      await save(page, id('friend'));
      await page.context().close();
    });
    await run('result', async (sc) => {
      const page = await open(platform, lang, sc);
      await save(page, id('result'));
      await save(await card(page, T(lang, 'Bugün 6 kişi', '6 people answered')), id('result-card'));
      await page.context().close();
    });
    await run('persona', async (sc) => {
      const page = await open(platform, lang, sc, '/profile');
      await save(page, id('persona'));
      await save(await card(page, T(lang, 'Tipimi paylaş', 'Share my type')), id('persona-card'));
      await page.getByText(T(lang, 'Tipimi paylaş', 'Share my type')).click();
      await page.waitForTimeout(900);
      await font(page, FONT[platform]);
      await save(await card(page, T(lang, 'Seninki hangisi?', 'What’s yours?'), '24px'), id('persona-share'));
      await page.context().close();
    });
    await run('next', async (sc) => {
      const page = await open(platform, lang, sc);
      const c = await card(page, T(lang, 'Yarının sorusu', 'Next question'));
      await save(c, id('next-card'));
      await page.context().close();
    });
    await run('welcome', async (sc) => {
      const page = await open(platform, lang, sc, '/onboarding');
      await save(page, id('welcome'));
      await page.context().close();
    });
    await run('city', async (sc) => {
      const page = await open(platform, lang, sc);
      await save(await card(page, T(lang, 'Şehrini de ekle', 'Add your city too')), id('city-card'));
      await page.context().close();
    });
    if (want('guess')) {
      const { renderFriendHtml } = tsx.require(path.join(repo, 'worker/src/lib/friend.ts'), import.meta.url);
      const q = question('2027-01-15');
      const html = renderFriendHtml({ lang, origin: 'https://x.test', nonce: 'n', android: platform === 'play', link: { code: 'aaaaaaaaaa', ownerName: T(lang, 'Elif', 'Emma'), question: q.text[lang], options: q.options.map((o) => ({ id: o.id, text: o[lang] })) } });
      const ctx = await browser.newContext({ viewport: { width: SIZE[platform].width, height: 700 }, deviceScaleFactor: 3, colorScheme: 'dark', reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      await page.route('**/*', (r) => (r.request().method() === 'POST' ? r.fulfill({ json: { ownerOption: 'a', correct: true, same: true } }) : r.fulfill({ contentType: 'text/html', body: html })));
      await page.goto('https://x.test/t/aaaaaaaaaa');
      await page.addStyleTag({ content: `*{font-family:${FONT[platform]}!important}` });
      await page.waitForTimeout(500);
      await save(page, id('guess'));
      for (let i = 0; i < 2; i++) { await page.locator('.opt.a').click(); await page.waitForTimeout(600); }
      const end = await page.locator('#cta').evaluate((e) => Math.floor(e.getBoundingClientRect().top)); // no store buttons in the pictures
      await page.screenshot({ path: path.join(out, id('guess-done') + '.png'), clip: { x: 0, y: 0, width: SIZE[platform].width, height: end } });
      await ctx.close();
    }
  }
}
await browser.close();
server.close();
