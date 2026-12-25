// Sample data for the store images. Every number is small on purpose (docs/ASO-v2.3.md §5) and every question is a real one from infra/.
import { readFileSync } from 'node:fs';

const all = JSON.parse(readFileSync(new URL('../../../../infra/questions-2027-q1.json', import.meta.url)));
const list = (Array.isArray(all) ? all : all.questions).map(({ date, ...q }) => ({ ...q, id: date }));
export const question = (day, status = 'live') => ({ ...list.find((q) => q.id === day), status });
const dayBefore = (day, n) => new Date(Date.parse(day) - n * 86400000).toISOString().slice(0, 10);

const place = { tr: { country: 'TR', city: 'İzmir' }, en: { country: 'US', city: 'Chicago' } };
const other = { tr: 'DE', en: 'CA' };
const name = { tr: 'Elif', en: 'Emma' };

function stats(byOption, lang, mine) {
  const total = Object.values(byOption).reduce((a, b) => a + b, 0);
  const home = { ...byOption };
  const away = Object.keys(home).find((k) => home[k] && (k !== mine || home[k] > 1));
  home[away] -= 1;
  return { total, byOption, byCountry: { [place[lang].country]: { total: total - 1, ...home }, [other[lang]]: { total: 1, [away]: 1 } }, byCity: {}, byGender: {}, byAge: {} };
}

/** One state of the app. `votes` includes the user's own answer. */
export function scene({ lang, day, votes, pick, guest, streak = 5, total = 12, city = false, links = [], labels = {}, history = [], signedIn = true, onboarded = true }) {
  const q = question(day);
  const p = place[lang];
  const s = votes && stats(votes, lang, pick);
  const uid = 'u1';
  const me = {
    uid, nickname: guest ? '' : name[lang], ...(guest ? { guest: true } : {}), lang, country: p.country, ...(city ? { city: p.city, countrySource: 'gps' } : { countrySource: 'ip' }),
    streak, bestStreak: Math.max(streak, 9), freezes: 1, suggestCredits: 0, totalAnswers: total, totalLikesReceived: 7, lastAnswerDate: pick ? day : dayBefore(day, 1),
    answeredToday: !!pick, ...(pick ? { todayAnswer: { id: `${day}_${uid}`, questionId: day, uid, optionId: pick, country: p.country, lang, likes: 0 } } : {}),
  };
  const statsByDay = { [day]: pick ? s : null };
  const db = { questions: { [day]: q }, answers: {} };
  for (const h of history) {
    db.questions[h.day] = question(h.day, 'archived');
    db.answers[`${h.day}_${uid}`] = { questionId: h.day, uid, optionId: h.pick };
    statsByDay[h.day] = stats(h.votes, lang, h.pick);
  }
  return {
    now: `${day}T16:18:24Z`,
    fx: { user: signedIn ? { uid, isAnonymous: !!guest } : null, db },
    storage: { 'oq:lang': lang, 'oq:onboarded': onboarded ? '1' : '0', 'oq:age13': '1', 'oq:pushAsked': '1', 'oq:friendLabels': JSON.stringify(labels), 'oq:friendSeen': JSON.stringify(Object.fromEntries(links.map((l) => [l.code, l.guesses.length]))) },
    api: {
      '/v1/today': { question: q, stats: { total: s ? s.total : 5, countries: 2 }, teaser: [] },
      '/v1/config': { adsEnabled: true },
      '/v1/me': me,
      '/v1/stats': { stats: statsByDay, locked: pick ? [] : [day] },
      '/v1/answers': { answers: [], nextCursor: null },
      '/v1/friend/links': links.map((l) => ({ questionId: day, questionText: q.text[lang], options: q.options, optionId: pick, createdAt: `${day}T12:00:00Z`, ...l })),
    },
  };
}

const g = (correct, same) => ({ correct, same, createdAt: '2027-01-15T13:00:00Z' });
export const SCENES = {
  tap: (lang) => ({ ...scene({ lang, day: '2027-02-05', guest: true, streak: 3, total: 3 }), tap: 'b' }),
  friend: (lang, platform) => // the Play picture is shorter: one link
   
    scene({
      lang, day: '2027-01-15', votes: { a: 4, b: 1, c: 2 }, pick: 'a',
      links: [{ code: 'aaaaaaaaaa', guesses: [g(true, true)] }, ...(platform === 'ios' ? [{ code: 'bbbbbbbbbb', guesses: [g(false, false)] }] : [])],
      labels: { aaaaaaaaaa: 'Can', bbbbbbbbbb: lang === 'tr' ? 'Ablam' : 'My sister' },
    }),
  result: (lang) => scene({ lang, day: '2027-01-14', votes: { a: 1, b: 4, c: 1 }, pick: 'b' }),
  persona: (lang) =>
    scene({
      lang, day: '2027-01-24', votes: { a: 1, b: 4, d: 3 }, pick: 'd', city: true, streak: 8, total: 8,
      history: [
        { day: '2027-01-24', pick: 'd', votes: { a: 1, b: 4, d: 3 } },
        { day: '2027-01-23', pick: 'b', votes: { a: 1, b: 4, c: 2 } },
        { day: '2027-01-22', pick: 'b', votes: { a: 4, b: 2, c: 1 } },
        { day: '2027-01-21', pick: 'c', votes: { a: 3, b: 1, c: 2 } },
        { day: '2027-01-20', pick: 'c', votes: { a: 1, b: 3, c: 2 } },
        { day: '2027-01-19', pick: 'a', votes: { a: 4, b: 1, c: 2 } },
        { day: '2027-01-18', pick: 'b', votes: { a: 1, b: 2, c: 3 } },
        { day: '2027-01-17', pick: 'a', votes: { a: 2, b: 3, c: 1, d: 1 } },
      ],
    }),
  welcome: (lang) => scene({ lang, day: '2027-01-14', signedIn: false, onboarded: false }),
  city: (lang) => scene({ lang, day: '2027-01-14', votes: { a: 1, b: 4, c: 1 }, pick: 'b' }),
};
SCENES.next = SCENES.persona;
