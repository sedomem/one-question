// "Friend guess" links (/t/:code): pure helpers, page renderer and link maintenance used by account deletion, guest merge and cron.
import type { Firestore, Write } from './firestore';
import { ApiError, addDays, chunk, isDayId, WRITE_BATCH } from './util';
import { buildPlayUrl, escapeHtml, safeHttps } from './share';

export type Lang = 'tr' | 'en';
export const LINK_TTL_MS = 14 * 86400_000;
export const LINK_WINDOW_DAYS = 7;
export const LINKS_PER_DAY = 20;
export const MAX_GUESSES = 20;
export const LIST_LIMIT = 30;

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const CODE_LEN = 10;
/** 10 random base58 chars; bytes ≥ 232 are rejected so every character is equally likely. */
export function friendCode(): string {
  let s = '';
  while (s.length < CODE_LEN) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 232 && s.length < CODE_LEN) s += B58[b % 58];
  return s;
}
export const isFriendCode = (v: unknown): v is string => typeof v === 'string' && /^[1-9A-HJ-NP-Za-km-z]{10}$/.test(v);
export const inLinkWindow = (qid: string, today: string): boolean => isDayId(qid) && qid <= today && qid > addDays(today, -LINK_WINDOW_DAYS);

// Derived keys: "newest 30 of this owner" and "links today for this question" each need only one automatic single-field index.
/** Sort key; `|` never occurs in a uid. */
export const ownerKey = (uid: string, createdAtIso: string) => `${uid}|${createdAtIso}`;
export const ownerDay = (uid: string, qid: string, day: string) => `${uid}|${qid}|${day}`;

export interface Guess { correct: boolean; same: boolean; createdAt: string }
export interface FriendLink {
  ownerUid: string; ownerName: string | null; ownerKey: string; ownerDay: string; lang: Lang; questionId: string; optionId: string;
  optionIds: string[]; createdAt: string; expiresAt: string; guessCount: number; guesses?: Guess[]; lastGuess: Guess | null;
}
export type LinkState = 'open' | 'full' | 'expired';
export const linkState = (l: FriendLink, at = Date.now()): LinkState =>
  Date.parse(l.expiresAt) <= at ? 'expired' : l.guessCount >= MAX_GUESSES ? 'full' : 'open';

// ---------- maintenance ----------
/** Commits in batches; documents that vanished meanwhile are skipped. */
async function commitExisting(fs: Firestore, writes: Write[]): Promise<void> {
  const gone = (e: unknown) => e instanceof ApiError && (e.status === 409 || e.status === 404);
  for (const batch of chunk(writes, WRITE_BATCH)) {
    try { await fs.commit(batch); } catch (e) {
      if (!gone(e)) throw e;
      for (const w of batch) { try { await fs.commit([w]); } catch (x) { if (!gone(x)) throw x; } }
    }
  }
}
export async function deleteFriendLinksOf(fs: Firestore, uid: string): Promise<void> {
  const links = await fs.queryAll({ collection: 'friendLinks', where: [['ownerUid', 'EQUAL', uid]], select: [] });
  await fs.commitChunked(links.map((l) => fs.del(l.path)));
}
/** Guest → member merge. ownerName stays as it was when the link was shared. Safe to repeat. */
export async function moveFriendLinks(fs: Firestore, fromUid: string, toUid: string): Promise<void> {
  if (fromUid === toUid) return;
  const links = await fs.queryAll<FriendLink>({ collection: 'friendLinks', where: [['ownerUid', 'EQUAL', fromUid]] });
  await commitExisting(fs, links.map(({ path, data: d }) =>
    fs.set(path, { ownerUid: toUid, ownerKey: ownerKey(toUid, d.createdAt), ownerDay: ownerDay(toUid, d.questionId, d.createdAt.slice(0, 10)) }, { precondition: { exists: true } })));
}
/** At most 4000 per run; the next cron run continues. */
export async function purgeExpiredFriendLinks(fs: Firestore, at: Date): Promise<void> {
  for (let i = 0; i < 10; i++) {
    const page = await fs.query({ collection: 'friendLinks', where: [['expiresAt', 'LESS_THAN', at]], select: [], limit: WRITE_BATCH });
    await fs.commitChunked(page.map((l) => fs.del(l.path)));
    if (page.length < WRITE_BATCH) return;
  }
}

// ---------- copy ----------
const COPY = {
  tr: {
    friend: 'Arkadaşın', friendMid: 'arkadaşın',
    ask: (n: string) => `${n} bu soruya ne dedi?`,
    askHint: 'Cevabı soru işaretinin noktasında saklı. Tahminini seç.',
    own: 'Peki sen ne dersin?',
    ownHint: (n: string) => `${n} yalnızca tahmininin tutup tutmadığını ve aynı cevabı verip vermediğinizi görür. Adın sorulmaz.`,
    change: 'Tahminimi değiştir', opening: 'Nokta açılıyor…', step: 'Adım', of: '/',
    results: { hitSame: 'Bildin! Üstelik ikiniz de aynı cevabı verdiniz.', hit: 'Bildin! Ama sen farklı düşünüyorsun.', same: 'Bilemedin ama ikiniz de aynı cevabı verdiniz.', miss: 'Bu sefer bilemedin.' },
    detail: (n: string) => `${n} “{o}” dedi, sen “{m}” dedin.`, detailSame: (_: string) => 'Ortak cevabınız: “{o}”.',
    you: 'Sen', guess: 'Tahminin',
    ctaTitle: 'Bugünün sorusunu sen de cevapla', ctaBody: 'Her gün tek soru. Cevapla, dünyanın ne dediğini gör.',
    play: 'Google Play’den indir', ios: 'App Store’dan indir', privacy: 'Gizlilik',
    net: 'Bağlantı kurulamadı. Cevabına tekrar dokun.', rate: 'Çok hızlı gidiyorsun. Bir dakika sonra tekrar dene.',
    noscript: 'Tahmin yapmak için tarayıcında JavaScript açık olmalı.',
    closed: {
      full: ['Bu link doldu', 'Bir linkle en fazla 20 kişi tahmin yapabiliyor. Uygulamada kendi cevabınla yeni bir link oluşturabilirsin.'],
      expired: ['Bu linkin süresi doldu', 'Linkler 14 gün açık kalır. Uygulamada her gün yeni bir soru var.'],
      unknown: ['Bu link bulunamadı', 'Silinmiş ya da eksik kopyalanmış olabilir. Arkadaşından linki tekrar göndermesini iste.'],
      rate: ['Çok hızlı gidiyorsun', 'Bir dakika bekleyip sayfayı yenile.'],
      error: ['Sayfa şu an açılamadı', 'Birazdan sayfayı yenileyip tekrar dene.'],
    },
  },
  en: {
    friend: 'Your friend', friendMid: 'your friend',
    ask: (n: string) => `What did ${n} say?`,
    askHint: 'The answer is hidden in the dot of the question mark. Pick your guess.',
    own: 'And what about you?',
    ownHint: (n: string) => `${n} only sees whether you guessed right and whether you two agree. We don’t ask your name.`,
    change: 'Change my guess', opening: 'Opening the dot…', step: 'Step', of: 'of',
    results: { hitSame: 'You got it! And you two agree.', hit: 'You got it! But you see it differently.', same: 'Wrong guess, but you two agree.', miss: 'Not this time.' },
    detail: (n: string) => `${n} said “{o}”, you said “{m}”.`, detailSame: (n: string) => `${n} and you both said “{o}”.`,
    you: 'You', guess: 'Your guess',
    ctaTitle: 'Answer today’s question yourself', ctaBody: 'One question a day. Answer it and see what the world says.',
    play: 'Get it on Google Play', ios: 'Download on the App Store', privacy: 'Privacy',
    net: 'No connection. Tap your answer again.', rate: 'That was quick. Try again in a minute.',
    noscript: 'Turn on JavaScript in your browser to make a guess.',
    closed: {
      full: ['This link is full', 'Up to 20 people can guess on one link. You can make your own in the app.'],
      expired: ['This link has expired', 'Links stay open for 14 days. There’s a new question in the app every day.'],
      unknown: ['We couldn’t find this link', 'It may have been deleted or copied incompletely. Ask your friend to send it again.'],
      rate: ['That was quick', 'Wait a minute, then refresh the page.'],
      error: ['This page didn’t load', 'Refresh the page in a moment to try again.'],
    },
  },
} as const;
export type ClosedReason = keyof (typeof COPY)['tr']['closed'];

export const friendPush = (lang: unknown): { title: string; body: string } =>
  lang === 'en'
    ? { title: 'One Question', body: 'A friend made their guess 👀 Did they get it right? Come see.' }
    : { title: 'One Question', body: 'Bir arkadaşın tahminini yaptı 👀 Bildi mi, gel bak.' };

// ---------- page ----------
const CSS = `
*{box-sizing:border-box}[hidden]{display:none!important}
html{background:#0B1420;color-scheme:dark;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;color:#F2F6FA;font:400 16px/1.5 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-tap-highlight-color:transparent}
.page{max-width:480px;min-height:100vh;margin:0 auto;padding:16px max(20px,env(safe-area-inset-right)) calc(20px + env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-left));display:flex;flex-direction:column}
main{flex:1}
header{display:flex;justify-content:space-between;color:#A9B8C8;font-size:15px;min-height:24px}
h1,h2{font-family:ui-rounded,"SF Pro Rounded",Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;margin:0;text-wrap:balance;overflow-wrap:anywhere}
h1:focus,h2:focus{outline:0}
p{margin:0;color:#A9B8C8}
.ask{display:flex;align-items:center;gap:20px;margin:24px 0 28px}
.mark{position:relative;flex:none;width:62px;height:98px}
.mark svg{display:block;width:100%;height:100%}
.dot{position:absolute;left:50%;top:89.2%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#F2F6FA;z-index:2}
.dot.off{visibility:hidden}
.dot.wait{animation:beat 1.6s ease-in-out 3}
.dot.busy{animation:beat .7s ease-in-out infinite}
.dot.empty{background:none;border:3px solid #A9B8C8}
@keyframes beat{50%{transform:scale(1.28)}}
.q{font-size:27px;line-height:1.22;font-weight:800;letter-spacing:-.015em}
.q.long{font-size:20px;line-height:1.32}
.prompt{font-size:20px;line-height:1.3;font-weight:700;margin-bottom:4px}
.done .prompt{font-size:25px;line-height:1.22;font-weight:800;letter-spacing:-.01em}
.hint{font-size:15px;margin-bottom:16px}
.opts{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.a{--c:#3CAFF6;--t:#112A3E}.b{--c:#FF8A5B;--t:#2D2528}.c{--c:#9B7BFF;--t:#1F223F}.d{--c:#2FD27A;--t:#102F2D}
.opt{display:flex;align-items:center;gap:14px;width:100%;min-height:58px;padding:12px 16px;border:2px solid transparent;border-radius:18px;background:var(--t);color:#F2F6FA;font-family:inherit;font-size:17px;font-weight:600;line-height:1.35;text-align:left;cursor:pointer;touch-action:manipulation;transition:transform .12s,border-color .12s;-webkit-appearance:none;appearance:none}
.opt:active{transform:scale(.98)}
.opt.picked{border-color:var(--c)}
.opt:disabled{color:#F2F6FA;opacity:1;cursor:default;transform:none}
.txt{flex:1;min-width:0;overflow-wrap:anywhere}
.ring{position:relative;flex:none;width:26px;height:26px;border:2px solid var(--c);border-radius:50%}
.ring.lit{background:var(--c)}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.tags:empty{display:none}
.tag{padding:2px 10px;border-radius:999px;border:1px solid #A9B8C8;color:#F2F6FA;font-size:13px;line-height:1.5;font-weight:600}
.tag.owner{background:var(--c);border-color:var(--c);color:#0B1420}
.bit{position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px;border-radius:50%;background:var(--c);pointer-events:none}
.link{min-height:44px;margin-top:8px;padding:8px 0;border:0;background:none;color:#3CAFF6;font-family:inherit;font-size:15px;font-weight:600;line-height:1.4;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.err{margin-top:12px;color:#FFB547;font-weight:600}.err:empty{display:none}
.cta{margin-top:32px}
.cta h2{font-size:20px;line-height:1.3;font-weight:700}
.cta p{margin:4px 0 16px}
.btn{display:flex;align-items:center;justify-content:center;min-height:52px;padding:12px 16px;margin-top:10px;border:2px solid #2C4663;border-radius:12px;color:#F2F6FA;font-weight:700;text-align:center;text-decoration:none}
.btn.primary{background:#3CAFF6;border-color:#3CAFF6;color:#0B1420}
.opt:focus-visible,.btn:focus-visible,.link:focus-visible,footer a:focus-visible{outline:3px solid #F2F6FA;outline-offset:3px}
footer{margin-top:28px;font-size:14px}footer a{display:inline-block;padding:10px 0;color:#A9B8C8}
@media(hover:hover){.opt:enabled:hover{border-color:var(--c)}}
@media(max-width:359px){.page{padding-left:16px;padding-right:16px}.ask{gap:14px;margin:14px 0 20px}.mark{width:48px;height:76px}.q{font-size:23px}.q.long{font-size:18px}.opt{min-height:52px;padding:10px 14px}.done .prompt{font-size:22px}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

// D is injected before this script. Only textContent is used for dynamic strings.
const JS = `
(function(){
var T=D.t,$=function(i){return document.getElementById(i)};
var opts=[].slice.call(document.querySelectorAll('.opt')),dot=$('dot'),prompt=$('prompt'),hint=$('hint'),change=$('change'),err=$('err'),count=$('count');
var step=1,guess=null,busy=false,ready=0,key='oq:t:'+D.code;
var calm=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
function by(id){return opts.filter(function(o){return o.getAttribute('data-id')===id})[0]}
function label(id){return by(id).querySelector('.name').textContent}
function say(h,p,n){prompt.textContent=h;hint.textContent=p;count.textContent=n+' / 3';count.setAttribute('aria-label',T.step+' '+n+' '+T.of+' 3')}
function focusPrompt(){prompt.focus({preventScroll:true});if(prompt.getBoundingClientRect().top<0)prompt.scrollIntoView()}
function pick(id){opts.forEach(function(o){o.classList.toggle('picked',o.getAttribute('data-id')===id)})}
function put(s,k,v){return s.split(/["“”]/.test(v)?'“'+k+'”':k).join(v)} // no marks around an option that has its own
function tag(id,text,cls){var s=document.createElement('span');s.className='tag '+cls;s.textContent=text;by(id).querySelector('.tags').appendChild(s)}
function go(n){
  step=n;ready=Date.now()+350;err.textContent='';pick(null);
  opts.forEach(function(o){o.querySelector('.tags').textContent=''});
  if(n===1){guess=null;say(T.ask,T.askHint,1)}else{say(T.own,T.ownHint,2);tag(guess,T.guess,'')}
  change.hidden=n!==2;focusPrompt();
}
function closed(why){
  $('play').hidden=true;$('closed').hidden=false;$('ctitle').textContent=T.closed[why][0];$('cbody').textContent=T.closed[why][1];
  count.textContent='';count.removeAttribute('aria-label');$('cta').hidden=false;$('ctitle').focus({preventScroll:true});window.scrollTo(0,0);
}
function settle(r,fresh){
  var res=T.results,same=r.o===r.m,hit=r.o===r.g;
  dot.className='dot off';by(r.o).querySelector('.ring').classList.add('lit');
  opts.forEach(function(o){o.querySelector('.tags').textContent=''});
  tag(r.o,T.name,'owner');tag(r.m,T.you,'');tag(r.g,T.guess,'');pick(r.o);
  $('play').classList.add('done');
  say(hit?(same?res.hitSame:res.hit):(same?res.same:res.miss),put(put(same?T.detailSame:T.detail,'{o}',label(r.o)),'{m}',label(r.m)),3);
  $('cta').hidden=false;if(fresh)focusPrompt();
}
function burst(ring){
  for(var i=0;i<10;i++){(function(i){
    var b=document.createElement('span');b.className='bit';ring.appendChild(b);
    var a=i/10*6.283,d=i%2?34:52;
    b.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:'translate('+Math.cos(a)*d+'px,'+Math.sin(a)*d+'px) scale(.2)',opacity:0}],{duration:620,easing:'cubic-bezier(.1,.7,.3,1)'}).onfinish=function(){b.remove()};
  })(i)}
}
function reveal(r){
  opts.forEach(function(o){o.disabled=true});change.hidden=true;
  if(calm||!dot.animate){settle(r,true);return}
  window.scrollTo(0,0);dot.className='dot';
  var ring=by(r.o).querySelector('.ring'),a=dot.getBoundingClientRect(),b=ring.getBoundingClientRect();
  var x=b.left+b.width/2-a.left-a.width/2,y=b.top+b.height/2-a.top-a.height/2;
  dot.animate([
    {transform:'translate(0,0) scale(1)',easing:'ease-out'},
    {transform:'translate(0,-10px) scale(1.35)',offset:.3,easing:'cubic-bezier(.5,0,.9,.5)'},
    {transform:'translate('+x+'px,'+y+'px) scale(1.15,.85)',offset:.8,easing:'ease-out'},
    {transform:'translate('+x+'px,'+y+'px) scale(1.18)'}
  ],{duration:950,fill:'forwards'}).onfinish=function(){settle(r,true);if(r.o===r.g)burst(ring)};
}
function send(own){
  busy=true;err.textContent='';pick(own);hint.textContent=T.opening;change.hidden=true;dot.className='dot busy';
  var ac=window.AbortController?new AbortController():null,timer=ac&&setTimeout(function(){ac.abort()},15000);
  function retry(m){busy=false;dot.className='dot';hint.textContent=T.ownHint;change.hidden=false;pick(null);err.textContent=m}
  fetch('/t/'+D.code+'/guess',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({guess:guess,own:own}),signal:ac?ac.signal:undefined}).then(function(res){
    return res.json().then(function(j){
      clearTimeout(timer);
      if(res.ok&&by(j.ownerOption)){
        var r={g:guess,m:own,o:j.ownerOption};
        try{localStorage.setItem(key,JSON.stringify(r))}catch(e){}
        reveal(r);
      }else if(res.status===404)closed('unknown');
      else if(res.status===410)closed(j.error&&j.error.code==='LINK_FULL'?'full':'expired');
      else retry(res.status===429?T.rate:T.net);
    });
  }).catch(function(){clearTimeout(timer);retry(T.net)});
}
opts.forEach(function(o){o.addEventListener('click',function(){
  if(busy||Date.now()<ready)return;
  var id=o.getAttribute('data-id');
  if(step===1){guess=id;go(2)}else send(id);
})});
change.addEventListener('click',function(){if(!busy)go(1)});
var saved=null;try{saved=JSON.parse(localStorage.getItem(key))}catch(e){}
if(saved&&by(saved.o)&&by(saved.m)&&by(saved.g)){
  $('play').hidden=false;$('closed').hidden=true;opts.forEach(function(o){o.disabled=true});settle(saved,false);
}else if(!D.closed)opts.forEach(function(o){o.disabled=false});
})();
`;

/** JSON that is safe inside an inline <script>. */
const scriptJson = (v: unknown) => JSON.stringify(v).replace(/[<>&\u2028\u2029]/g, (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));

/** Gradient ids differ per copy: a gradient inside a hidden section would not paint the visible one. */
const mark = (dotClass: string) => `<div class="mark" aria-hidden="true"><svg viewBox="180 130 152 240"><defs><linearGradient id="g-${dotClass}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3CAFF6"/><stop offset="1" stop-color="#1478D4"/></linearGradient></defs><path d="M204 212C204 176 228 154 256 154C288 154 308 176 308 202C308 224 294 238 276 250C262 259 256 268 256 292" fill="none" stroke="url(#g-${dotClass})" stroke-width="36" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="dot ${dotClass}" id="dot"></span></div>`;

export interface FriendPageOpts {
  lang: Lang; origin: string; nonce: string; android: boolean; appStoreUrl?: string;
  /** Set when no guess can be made. */
  closed?: ClosedReason;
  /** Never pass the owner's option here: everything in it ends up in the page. */
  link?: { code: string; ownerName: string | null; question: string; options: { id: string; text: string }[] };
}

export function renderFriendHtml(o: FriendPageOpts): string {
  const t = COPY[o.lang], e = escapeHtml, l = o.link;
  const name = l?.ownerName || t.friend, mid = l?.ownerName || t.friendMid;
  const ask = t.ask(o.lang === 'tr' ? name : mid);
  const title = l ? ask : t.closed[o.closed ?? 'unknown'][0];
  const desc = l ? l.question : t.ctaBody;
  const url = l ? `${o.origin}/t/${l.code}` : o.origin;
  const img = `${o.origin}/s/og.png`;

  const ios = safeHttps(o.appStoreUrl);
  const playFirst = o.android || !ios;
  const btn = (href: string, label: string, primary: boolean) => `<a class="btn${primary ? ' primary' : ''}" href="${e(href)}" rel="noopener">${e(label)}</a>`;
  const playBtn = btn(buildPlayUrl({ source: 'friend' }), t.play, playFirst);
  const iosBtn = ios ? btn(ios, t.ios, !playFirst) : '';
  const cta = `<section class="cta" id="cta"${l && !o.closed ? ' hidden' : ''}><h2>${e(t.ctaTitle)}</h2><p>${e(t.ctaBody)}</p>${playFirst ? playBtn + iosBtn : iosBtn + playBtn}</section>`;

  const [ct, cb] = t.closed[o.closed ?? 'unknown'];
  const closed = `<section id="closed"${o.closed ? '' : ' hidden'}><div class="ask">${mark('empty').replace(' id="dot"', '')}<h1 class="q" id="ctitle" tabindex="-1">${e(ct)}</h1></div><p id="cbody">${e(cb)}</p></section>`;
  const play = l ? `<section id="play"${o.closed ? ' hidden' : ''}>
<div class="ask">${mark('wait')}<h1 class="q${l.question.length > 90 ? ' long' : ''}">${e(l.question)}</h1></div>
<h2 class="prompt" id="prompt" tabindex="-1" aria-describedby="hint">${e(ask)}</h2><p class="hint" id="hint">${e(t.askHint)}</p>
<ul class="opts">${l.options.map((x) => `<li><button type="button" class="opt ${e(x.id)}" data-id="${e(x.id)}" disabled><span class="ring" aria-hidden="true"></span><span class="txt"><span class="name">${e(x.text)}</span><span class="tags"></span></span></button></li>`).join('')}</ul>
<p class="err" id="err" role="alert"></p>
<button type="button" class="link" id="change" hidden>${e(t.change)}</button>
</section>` : '';
  const data = l && {
    code: l.code, closed: !!o.closed,
    t: {
      ask, askHint: t.askHint, own: t.own, ownHint: t.ownHint(name), opening: t.opening, step: t.step, of: t.of, results: t.results, name, you: t.you, guess: t.guess,
      detail: t.detail(name), detailSame: t.detailSame(name), net: t.net, rate: t.rate, closed: { full: t.closed.full, expired: t.closed.expired, unknown: t.closed.unknown },
    },
  };
  return `<!doctype html>
<html lang="${o.lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${e(title)}</title>
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#0B1420">
<meta name="format-detection" content="telephone=no">
<meta name="description" content="${e(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="One Question">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(desc)}">
<meta property="og:url" content="${e(url)}">
<meta property="og:image" content="${e(img)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:,">
<style nonce="${o.nonce}">${CSS}</style></head><body><div class="page">
<header><span>One Question</span>${l ? `<span id="count"${o.closed ? '' : ` aria-label="${e(`${t.step} 1 ${t.of} 3`)}"`} role="img">${o.closed ? '' : '1 / 3'}</span>` : ''}</header>
<main>${play}${closed}${l && !o.closed ? `<noscript><p class="err">${e(t.noscript)}</p></noscript>` : ''}${cta}</main>
<footer><a href="/legal/privacy">${e(t.privacy)}</a></footer>
</div>${data ? `<script nonce="${o.nonce}">var D=${scriptJson(data)};${JS}</script>` : ''}</body></html>`;
}
