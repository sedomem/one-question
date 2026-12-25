// Store images from the raw UI pictures (capture.mjs). Usage: node compose.mjs [work dir]   ONLY=01,feature to limit.
// One system: the ground is the colour of an answer option (A blue, B coral, C purple, D green), then streak amber and white.
// All: ./build-ui.sh && node capture.mjs && node compose.mjs
// The question mark of the logo loses its dot; in every picture the dot is somewhere in the story.
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { question } from './fixtures.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const sharp = require(process.env.SHARP || '/opt/npm-tools/node_modules/sharp');
const tsx = require(process.env.TSX || '/opt/npm-tools/node_modules/tsx/dist/cjs/api/index.cjs');
const here = import.meta.dirname, repo = path.resolve(here, '../../../..');
const raw = path.join(process.argv[2] || '/tmp/oq-shots', 'raw'), out = path.resolve(here, '..');
const { widgetProps } = tsx.require(path.join(repo, 'mobile/src/lib/widget.ts'), import.meta.url);

const INK = '#0B1420', PALE = '#F2F6FA';
const C = { blue: '#3CAFF6', coral: '#FF8A5B', purple: '#9B7BFF', green: '#2FD27A', amber: '#FFB547' };
const W = 1320; // every phone picture is drawn 1320 wide and scaled at the end

const uri = {};
const img = (name) => (uri[name] ??= `data:image/png;base64,${readFileSync(path.join(raw, name + '.png')).toString('base64')}`);
/** Position helper: x, y are the top left corner before rotation. */
const at = (x, y, w, extra = '') => `position:absolute;left:${x}px;top:${y}px;width:${w}px;${extra}`;
const PT = { ios: 440, play: 412 };
/** App screen in a plain slab, no phone model. */
const slab = (name, x, y, w, { rot = 0, crop, extra = '' } = {}) =>
  `<div class="slab" style="${at(x, y, w, `transform:rotate(${rot}deg);${crop ? `height:${crop}px;` : ''}${extra}`)}"><img src="${img(name)}"></div>`;
/** A card of the app lifted off its screen; pt = its width in the app, for the right corner radius. */
const lifted = (name, x, y, w, pt, rot = 0, r = 16) => `<img class="lift" src="${img(name)}" style="${at(x, y, w, `border-radius:${(r * w) / pt}px;transform:rotate(${rot}deg)`)}">`;
const dot = (cx, cy, r, color, extra = '') => `<i style="${at(cx - r, cy - r, r * 2, `height:${r * 2}px;border-radius:50%;background:${color};${extra}`)}"></i>`;
const ring = (cx, cy, r, width, color, extra = '') => dot(cx, cy, r, 'none', `border:${width}px solid ${color};${extra}`);
/** Hook of the logo's question mark. (x, y) = top left of its 144x178 box, h = height; returns where its dot belongs. */
const hook = (x, y, h, color) => {
  const s = h / 178;
  return {
    svg: `<svg style="${at(x, y, 144 * s, `height:${h}px`)}" viewBox="184 134 144 178"><path d="M204 212C204 176 228 154 256 154C288 154 308 176 308 202C308 224 294 238 276 250C262 259 256 268 256 292" fill="none" stroke="${color}" stroke-width="36" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    x: x + 72 * s, y: y + 210 * s, r: 21 * s,
  };
};
const caption = (text, f, y = 104) => `<h1 class="fit" data-max="${f === 'ios' ? 168 : 152}" data-h="560" style="${at(88, y, 1144)}">${text.replace(/\n/g, '<br>')}</h1>`;

const T = {
  tr: {
    tap: 'Günün sorusunu\ntek dokunuşla\ncevapla', friend: 'Arkadaşın\nseni ne kadar\ntanıyor?', result: 'Anketi cevapla,\nsonucu\nhemen gör',
    persona: '7 cevapta\nkişi kartın\nhazır', next: 'Serini koru,\nyarının sorusunu\nbekle', widget: 'Günlük serin\nana ekranında', start: 'Kayıt olmadan\nbaşla, konum\nisteğe bağlı',
    feature: 'Her gün\ntek soru.', featureSub: 'Arkadaşın cevabını bilebilir mi?', thumb: 'Sen ne\nyapardın?',
  },
  en: {
    tap: 'Answer the\ndaily question\nin one tap', friend: 'How well\ndo your friends\nknow you?', result: 'Answer\nthe poll, see\nthe results',
    persona: 'Get your persona\ncard after\n7 answers', next: 'Keep your streak,\ncount down\nto tomorrow', widget: 'Your streak on\nyour home screen', start: 'Start without\nan account,\nlocation optional',
    feature: 'One question\na day.', featureSub: 'Can your friends guess your answer?', thumb: 'What would\nyou do?',
  },
};

/** Android widget: values of mobile/src/widgets/TodayWidget.android.tsx, texts from lib/widget.ts. 1dp = k px. */
function widget(lang, x, y, w) {
  const q = question('2027-01-24');
  const p = widgetProps({ question: q.text[lang], day: q.id, answered: false, streak: 8, lang });
  const k = w / 348;
  return `<div style="${at(x, y, w, `height:${140 * k}px;box-sizing:border-box;padding:${14 * k}px;border-radius:${20 * k}px;background:${INK};font-family:Roboto,'Noto Color Emoji';line-height:1.18;box-shadow:0 30px 70px rgba(11,20,32,.35)`)}">
    <div style="font-size:${12 * k}px;font-weight:700;color:#3CAFF6">${p.label}</div><div style="height:${6 * k}px"></div>
    <div style="font-size:${16 * k}px;font-weight:700;color:#F2F6FA">${p.title}</div><div style="height:${6 * k}px"></div>
    <div style="font-size:${12 * k}px;color:#A9B8C8">${p.status}</div></div>`;
}

const SHOTS = {
  '01-daily-question': (f, l, H) => {
    const ios = f === 'ios', s = ios ? 960 : 1000, x = W - s - 88, y = ios ? 690 : 650, k = (s - 24) / PT[f];
    const b = JSON.parse(readFileSync(path.join(raw, `tap-${f}-${l}.json`), 'utf8'));
    const cx = x + 12 + b.x * k, cy = y + 12 + b.y * k;
    const q = hook(cx - 72 * 7.2, cy - 210 * 7.2, 178 * 7.2, 'rgba(255,255,255,.34)');
    return [C.blue, `${q.svg}${[190, 260, 335].map((r, i) => ring(cx, cy, r, 16, `rgba(255,255,255,${0.95 - i * 0.28})`)).join('')}${caption(T[l].tap, f)}
      ${slab(`tap-${f}-${l}`, x, y, s)}${ring(cx, cy, 25 * k, 8, '#fff')}`];
  },
  '02-friend-guess': (f, l, H) => {
    const ios = f === 'ios', w = ios ? 960 : 736, y = ios ? 1590 : 1318;
    return [C.coral, `${dot(1130, 700, 330, 'rgba(255,255,255,.3)')}${caption(T[l].friend, f)}
      ${slab(`guess-done-${f}-${l}`, W - w - 72, y, w, { rot: 2 })}${lifted(`friend-card-${f}-${l}`, 72, ios ? 710 : 636, ios ? 1060 : 980, PT[f] - 32, -2)}`];
  },
  '03-results': (f, l, H) => {
    const ios = f === 'ios', s = ios ? 960 : 900, card = ios ? 1176 : 1140, y = ios ? 690 : 640, top = ios ? 1335 : 1186;
    // iOS has room for the headline as dots: four of six. Play gets a loose crowd.
    const crowd = ios
      ? Array.from({ length: 6 }, (_, i) => dot(168 + i * 196.8, 2620, 80, i < 4 ? '#fff' : 'rgba(255,255,255,.34)')).join('')
      : [[1236, 372, 46], [1118, 470, 70], [1252, 566, 58], [980, 560, 36], [84, 900, 44], [1246, 860, 36]].map(([a, b, r]) => dot(a, b, r, 'rgba(255,255,255,.34)')).join('');
    return [C.purple, `${crowd}${caption(T[l].result, f)}
      ${slab(`result-${f}-${l}`, (W - s) / 2, y, s, { crop: ios ? 1100 : 1200 })}${lifted(`result-card-${f}-${l}`, (W - card) / 2, top, card, PT[f] - 32)}`];
  },
  '04-persona': (f, l, H) => {
    const ios = f === 'ios', s = ios ? 960 : 860, cs = ios ? 1176 : 960, cap = H - (ios ? 640 : 560);
    const row = Array.from({ length: 7 }, (_, i) => dot(128 + i * 177, cap - 78, 40, 'rgba(255,255,255,.45)')).join('');
    return [C.green, `${row}${slab(`persona-${f}-${l}`, 88, ios ? 0 : -70, s, { crop: ios ? 790 : 740, extra: 'border-top-left-radius:0;border-top-right-radius:0;' })}
      ${lifted(`persona-share-${f}-${l}`, W - cs - 72, ios ? 800 : 668, cs, 360, ios ? 2 : 3, 24)}${caption(T[l].persona, f, cap)}`];
  },
  '05-streak': (f, l, H) => {
    if (f === 'play') {
      // An invented home screen: every other app is just a dot.
      const r = 92;
      const spots = Array.from({ length: 16 }, (_, i) => {
        const cx = 180 + (i % 4) * 320, cy = 1330 + Math.floor(i / 4) * 272;
        return i === 5 ? `<img src="data:image/svg+xml;base64,${readFileSync(path.join(repo, 'store/brand/logo.svg')).toString('base64')}" style="${at(cx - r * 1.28, cy - r * 1.28, r * 2.56)}">` : dot(cx, cy, r, 'rgba(255,255,255,.42)');
      }).join('');
      return [C.amber, `${caption(T[l].widget, f)}${spots}${widget(l, 88, 560, W - 176)}`];
    }
    // Eight answered days, growing.
    const days = Array.from({ length: 8 }, (_, i) => dot(166, 2700 - i * 262, 26 + i * 7, i === 7 ? '#fff' : `rgba(255,255,255,${0.4 + i * 0.05})`)).join('');
    return [C.amber, `${days}${caption(T[l].next, f)}${slab(`persona-${f}-${l}`, W - 960 - 40, 690, 960)}${lifted(`next-card-${f}-${l}`, 60, 1752, 1200, PT[f] - 32)}`];
  },
  '06-private-start': (f, l, H) => {
    const ios = f === 'ios', s = ios ? 960 : 860, x = W - s - 88, y = ios ? 690 : 650;
    const h = hook(-170, ios ? 1000 : 700, 1150, '#D7E3EE');
    return [PALE, `${h.svg}${ring(h.x, h.y, h.r, 26, '#B9CBDB', 'border-style:dashed;')}${caption(T[l].start, f)}
      ${slab(`welcome-${f}-${l}`, x, y, s)}${lifted(`city-card-${f}-${l}`, 72, ios ? 1890 : 1674, ios ? 1176 : 1130, PT[f] - 32)}`];
  },
};

const html = (w, h, scale, ground, body) => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${ground}}
.stage{position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(${scale});width:${w / scale}px;height:${h / scale}px;overflow:hidden}
h1{margin:0;font-family:'Inter Display';font-weight:900;letter-spacing:-.03em;line-height:1;color:${INK};white-space:nowrap}
.slab{overflow:hidden;border-radius:72px;background:${INK};border:12px solid ${INK};box-shadow:0 40px 90px rgba(11,20,32,.28)}
.slab img{display:block;width:100%}
.lift{display:block;box-shadow:0 0 0 3px rgba(255,255,255,.16),0 44px 90px rgba(5,10,16,.6)}
</style><div class="stage">${body}</div><script>
document.fonts.ready.then(()=>{document.querySelectorAll('.fit').forEach(e=>{let s=+e.dataset.max;const w=e.clientWidth;for(;;s-=2){e.style.fontSize=s+'px';if(e.scrollWidth<=w&&e.offsetHeight<=+e.dataset.h||s<40)break}});document.title='ok'})
</script>`;

const browser = await chromium.launch();
const only = process.env.ONLY?.split(',');
async function draw(file, w, h, scale, ground, body) {
  if (only && !only.some((o) => file.includes(o))) return;
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(html(w, h, scale, ground, body));
  await page.waitForFunction(() => document.title === 'ok' && [...document.images].every((i) => i.complete));
  const target = path.join(out, file);
  mkdirSync(path.dirname(target), { recursive: true });
  await sharp(await page.screenshot()).removeAlpha().toColourspace('srgb').png({ compressionLevel: 9 }).toFile(target);
  await page.close();
}

for (const l of ['tr', 'en']) {
  for (const [f, w, h] of [['ios', 1320, 2868], ['play', 1080, 1920]]) {
    for (const [name, make] of Object.entries(SHOTS)) {
      const [ground, body] = make(f, l, (h * W) / w);
      await draw(`${f}/${l}/${name}.png`, w, h, w / W, ground, body);
    }
  }
  // Feature graphic: the dot has left the question mark and picked one of the four answers.
  {
    const h = hook(636, 40, 306, '#fff');
    const row = ['blue', 'coral', 'purple', 'green'].map((c, i) => (c === 'coral' ? '' : dot(h.x - 98 + i * 98, 408, 26, INK, 'opacity:.18;'))).join('');
    await draw(`feature-${l}.png`, 1024, 500, 1, C.blue, `${h.svg}${row}${dot(h.x, 408, 37, INK)}${ring(h.x, 408, 54, 6, '#fff')}
      <h1 class="fit" data-max="104" data-h="230" style="${at(56, 118, 510)}">${T[l].feature.replace('\n', '<br>')}</h1>
      <p style="${at(58, 352, 520, `margin:0;font:700 27px/1.25 'Inter Display';color:${INK}`)}">${T[l].featureSub}</p>`);
  }
  // Still for the promo video: a real question, no numbers. The middle stays calm under the play button.
  {
    const h = hook(858, 64, 420, C.blue);
    await draw(`video-thumb-${l}.png`, 1280, 720, 1, INK, `${h.svg}${dot(h.x, h.y, h.r * 1.15, C.coral)}
      <h1 class="fit" data-max="112" data-h="250" style="${at(64, 52, 640)};color:#fff">${T[l].thumb.replace('\n', '<br>')}</h1>
      ${lifted(`question-card-ios-${l}`, 64, 318, 640, 408)}`);
  }
}
await browser.close();
