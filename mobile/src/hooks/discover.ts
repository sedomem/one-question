import { api } from '@/lib/api';
import type { OptionId } from '@/lib/types';

export interface DiscoverData {
  questionId: string;
  total: number;
  options: { id: OptionId; count: number; pct: number }[];
  mine: { optionId: OptionId; worldPct: number; countryPct: number | null } | null;
  mostDifferent: { country: string; total: number; optionId: OptionId; diff: number }[];
  ages: { group: string; total: number; options: { id: OptionId; pct: number }[] }[];
  ageGap: { optionId: OptionId; points: number; a: string; b: string } | null;
  countries: { code: string; total: number }[];
  cities: { key: string; total: number }[]; // key = 'CC|City'
}

export type CompareType = 'country' | 'age' | 'city';

export interface CompareData {
  questionId: string;
  type: CompareType;
  a: { key: string; total: number };
  b: { key: string; total: number };
  options: { id: OptionId; aPct: number; bPct: number; diff: number }[];
  mostDifferent?: unknown;
}

export const fetchDiscover = (questionId: string) =>
  api<DiscoverData>(`/v1/discover?${new URLSearchParams({ questionId }).toString()}`);

/** `b` omitted = world average. 422 NOT_ENOUGH_DATA / 403 ANSWER_FIRST surface as ApiError. */
export function fetchCompare(p: { questionId: string; type: CompareType; a: string; b?: string | null }) {
  const qs = new URLSearchParams({ questionId: p.questionId, type: p.type, a: p.a });
  if (p.b) qs.set('b', p.b);
  return api<CompareData>(`/v1/compare?${qs.toString()}`);
}
