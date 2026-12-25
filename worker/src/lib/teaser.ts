/** Yesterday's result teaser for the evening reminder: "the world said 61% X". Null when not computable. */
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
/** In quotation marks, unless the option has its own. */
const quoted = (s: string) => (/["“”]/.test(s) ? s : `"${s}"`);

export function resultTeaser(q: Record<string, any> | undefined, stats: Record<string, any> | undefined, lang: 'tr' | 'en'): string | null {
  const opts: { id: string; tr?: string; en?: string }[] = Array.isArray(q?.options) ? q!.options : [];
  const by = stats?.byOption;
  if (!opts.length || !by) return null;
  const counts = opts.map((o) => ({ o, n: typeof by[o.id] === 'number' && by[o.id] > 0 ? by[o.id] : 0 }));
  const sum = counts.reduce((s, c) => s + c.n, 0);
  if (sum < 20) return null; // too few votes to be meaningful
  const top = counts.reduce((m, c) => (c.n > m.n ? c : m));
  const label = (lang === 'en' ? top.o.en || top.o.tr : top.o.tr || top.o.en) || '';
  if (!label) return null;
  const pct = Math.round((top.n / sum) * 100);
  return lang === 'en'
    ? `Yesterday the world said ${pct}% ${quoted(clip(label, 40))}. What will today bring?`
    : `Dün dünya %${pct} ${quoted(clip(label, 40))} dedi. Bugün ne olacak?`;
}
