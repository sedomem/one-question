// Pure render helpers for the public share landing page (/s/:day). No I/O, no user data.

export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.sedomem.onequestion';

export interface Utm { source?: string; medium?: string; campaign?: string; content?: string }

/** UTM values come from a public URL: keep only [a-z0-9_-], max 40 chars, so the referrer string cannot be abused. */
export const cleanUtm = (v: string | undefined | null): string | undefined => {
  const s = (v ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
  return s || undefined;
};

/** Play Store URL with an install-referrer payload (read by Google Ads / Play for attribution). Source defaults to "share". */
export function buildPlayUrl(u: Utm = {}): string {
  const parts: [string, string | undefined][] = [
    ['utm_source', cleanUtm(u.source) ?? 'share'], ['utm_medium', cleanUtm(u.medium)],
    ['utm_campaign', cleanUtm(u.campaign)], ['utm_content', cleanUtm(u.content)],
  ];
  const ref = parts.filter(([, v]) => v).map(([k, v]) => `${k}%3D${v}`).join('%26');
  return `${PLAY_URL}&referrer=${ref}`;
}

export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

/** XML 1.0 escape; also strips characters that are illegal in XML. */
export const escapeXml = (s: string): string =>
  escapeHtml(s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, ''));

/** Greedy word wrap into at most maxLines lines of ~maxChars; last line is ellipsized when text overflows. */
export function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  let i = 0;
  for (; i < words.length; i++) {
    let w = words[i];
    if (w.length > maxChars) w = w.slice(0, maxChars - 1) + '…';
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else {
      if (lines.length === maxLines - 1) break;
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) {
    if (i < words.length) cur = (cur.length >= maxChars ? cur.slice(0, maxChars - 1) : cur) + '…';
    lines.push(cur);
  }
  return lines;
}

export const isAndroidUA = (ua: string | undefined | null): boolean => /android/i.test(ua ?? '');

const COPY = {
  tr: { title: 'One Question – Günün Sorusu', cta: 'Sen ne dersin? Günün sorusunu yanıtla ve dünyanın cevabını gör.', play: 'Google Play\'den indir', ios: 'App Store\'dan indir', label: 'Günün Sorusu' },
  en: { title: 'One Question – Question of the Day', cta: 'What do you think? Answer today\'s question and see the world\'s answer.', play: 'Get it on Google Play', ios: 'Download on the App Store', label: 'Question of the Day' },
} as const;

export interface ShareOpts { day: string; question: string; lang: 'tr' | 'en'; origin: string; android: boolean; appStoreUrl?: string; utm?: Utm }

export const safeHttps = (u: string | undefined): string | null => {
  if (!u) return null;
  try { const p = new URL(u); return p.protocol === 'https:' ? p.href : null; } catch { return null; }
};

export function renderShareHtml(o: ShareOpts): string {
  const t = COPY[o.lang];
  const q = o.question.length > 300 ? o.question.slice(0, 299) + '…' : o.question;
  const pageUrl = `${o.origin}/s/${o.day}${o.lang === 'en' ? '?lang=en' : ''}`;
  const img = `${o.origin}/s/og.png`;
  const play = buildPlayUrl(o.utm);
  const ios = safeHttps(o.appStoreUrl);
  const e = escapeHtml;
  const playBtn = `<a class="btn ${o.android || !ios ? 'primary' : ''}" href="${e(play)}" rel="noopener">${e(t.play)}</a>`;
  const iosBtn = ios ? `<a class="btn ${o.android ? '' : 'primary'}" href="${e(ios)}" rel="noopener">${e(t.ios)}</a>` : '';
  const buttons = o.android ? playBtn + iosBtn : iosBtn + playBtn;
  return `<!doctype html>
<html lang="${o.lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(t.title)}</title>
<meta name="description" content="${e(q)}">
<link rel="canonical" href="${e(pageUrl)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="One Question">
<meta property="og:title" content="${e(t.title)}">
<meta property="og:description" content="${e(q)}">
<meta property="og:url" content="${e(pageUrl)}">
<meta property="og:image" content="${e(img)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${e(t.title)}">
<meta name="twitter:description" content="${e(q)}">
<meta name="twitter:image" content="${e(img)}">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1020;color:#f2f5ff;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:20px}
.card{max-width:520px;width:100%;background:linear-gradient(160deg,#121a36,#0e1630);border:1px solid #24305c;border-radius:20px;padding:32px 28px;box-shadow:0 20px 60px #0008}
.brand{color:#6ea8ff;font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:13px}
.label{margin-top:18px;color:#9aa8d6;font-size:14px}
h1{font-size:26px;line-height:1.3;margin:8px 0 18px;overflow-wrap:anywhere}
p{color:#c4cdee;margin:0 0 22px}
.btn{display:block;text-align:center;text-decoration:none;color:#cfe0ff;border:1px solid #2f4180;border-radius:12px;padding:13px 16px;margin-top:10px;font-weight:600}
.btn.primary{background:#2f6bff;border-color:#2f6bff;color:#fff;font-size:17px;padding:15px 16px}
</style></head><body>
<main class="card"><div class="brand">One Question</div>
<div class="label">${e(t.label)} · ${e(o.day)}</div>
<h1>${e(q)}</h1>
<p>${e(t.cta)}</p>
${buttons}
</main></body></html>`;
}

/** 1200x630 SVG card. NOTE: some crawlers (Facebook, LinkedIn, WhatsApp, X) do not render SVG og:image and need a PNG; this is a no-dependency fallback. */
export function renderShareSvg(question: string, lang: 'tr' | 'en'): string {
  const t = COPY[lang];
  const lines = wrapText(question, 30, 3);
  const y0 = 300 - ((lines.length - 1) * 38);
  const tspans = lines.map((l, i) => `<text x="80" y="${y0 + i * 76}" font-size="60" font-weight="700" fill="#f2f5ff">${escapeXml(l)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#121a36"/><stop offset="1" stop-color="#0b1020"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#g)"/>
<rect x="0" y="0" width="14" height="630" fill="#2f6bff"/>
<text x="80" y="110" font-size="30" font-weight="700" letter-spacing="4" fill="#6ea8ff">ONE QUESTION</text>
<text x="80" y="160" font-size="28" fill="#9aa8d6">${escapeXml(t.label)}</text>
${tspans}
<text x="80" y="570" font-size="28" fill="#9aa8d6">${escapeXml(t.cta)}</text>
</svg>`;
}
