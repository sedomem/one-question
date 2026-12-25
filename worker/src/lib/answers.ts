// Admin answer-list helpers (pure, no I/O). The admin list shows what other users already see
// (nickname, country, city, option, comment) plus moderation fields. It never exposes
// uid, e-mail, gender or age group.

export const ADMIN_ANSWER_STATUSES = ['visible', 'pending', 'hidden', 'guest'] as const;
export const ADMIN_ANSWER_OPTIONS = ['a', 'b', 'c', 'd'] as const;
export const ADMIN_ANSWER_PAGE = 100;

export interface AdminAnswerRow {
  id: string; nickname: string | null; country: string | null; city: string | null;
  optionId: string | null; comment: string | null; likes: number; status: string;
  lang: string | null; flagged: boolean; createdAt: unknown;
}

/** Whitelist projection of an answer document. */
export function adminAnswerRow(d: { id: string; data: Record<string, any> }): AdminAnswerRow {
  const a = d.data;
  return {
    id: d.id,
    nickname: typeof a.nickname === 'string' ? a.nickname : null,
    country: typeof a.country === 'string' ? a.country : null,
    city: typeof a.city === 'string' ? a.city : null,
    optionId: typeof a.optionId === 'string' ? a.optionId : null,
    comment: typeof a.comment === 'string' ? a.comment : null,
    likes: Number.isFinite(a.likes) ? Number(a.likes) : 0,
    status: typeof a.status === 'string' ? a.status : 'visible',
    lang: typeof a.lang === 'string' ? a.lang : null,
    flagged: a.moderation?.flagged === true,
    createdAt: a.createdAt ?? null,
  };
}
