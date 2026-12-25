export type Lang = 'tr' | 'en';
export type OptionId = 'a' | 'b' | 'c' | 'd';
export type Gender = 'female' | 'male' | 'other' | 'na';
export const GENDERS: readonly Gender[] = ['female', 'male', 'other', 'na'];
export const AGE_GROUPS = ['13-17', '18-24', '25-34', '35-44', '45-54', '55+'] as const;
/** Language picker chips (label is each language's own name). */
export const LANGUAGES: readonly { id: Lang; label: string }[] = [
  { id: 'tr', label: 'Türkçe' },
  { id: 'en', label: 'English' },
];

export interface Localized {
  tr: string;
  en: string;
}

export interface QuestionOption extends Localized {
  id: OptionId;
}

export interface Question {
  id: string;
  text: Localized;
  type: 'choice' | 'text';
  options?: QuestionOption[];
  allowComment: boolean;
  category?: string;
  status: 'draft' | 'scheduled' | 'live' | 'archived';
  sponsor?: { name: string; url?: string; logoUrl?: string };
  aiSummary?: Localized;
  /** Günün Sözü. Server shows it only when approved; old questions have none. Read via `quoteOf`. */
  quote?: Partial<Localized> & { approved?: boolean };
  /** Nickname of the member who suggested the question (only when they chose to be named). */
  suggestedBy?: string;
}

export type Bucket = { total: number } & Partial<Record<OptionId, number>>;

export interface Stats {
  total: number;
  byOption: Partial<Record<OptionId, number>>;
  byCountry: Record<string, Bucket>;
  byCity: Record<string, Bucket>;
  byGender: Record<string, Bucket>;
  byAge: Record<string, Bucket>;
}

export interface UserProfile {
  uid: string;
  nickname: string;
  lang: Lang;
  gender?: Gender;
  birthYear?: number;
  ageGroup?: string;
  country?: string;
  city?: string;
  streak: number;
  bestStreak: number;
  lastAnswerDate?: string;
  freezes: number;
  suggestCredits: number;
  totalAnswers: number;
  totalLikesReceived: number;
}

export interface Answer {
  id: string;
  questionId: string;
  uid: string;
  nickname: string;
  country: string;
  city?: string;
  optionId?: OptionId;
  comment?: string;
  lang: Lang;
  likes: number;
  liked?: boolean;
  pinned?: boolean;
  status?: string;
  createdAt?: unknown;
}

export interface MeResponse extends UserProfile {
  /** Anonymous session without a profile; `nickname` is then ''. */
  guest?: boolean;
  /** How the server learned the country; undefined on older accounts. */
  countrySource?: 'gps' | 'manual' | 'ip' | null;
  answeredToday: boolean;
  todayAnswer?: Answer;
}

export interface TodayResponse {
  question: Question | null;
  stats: { total: number; countries: number };
  teaser: { nickname: string; country: string; likes: number }[];
}

export interface AppConfig {
  minVersion?: string;
  latestVersion?: string;
  adsEnabled?: boolean;
  rewardedSuggest?: boolean;
  maintenance?: boolean;
}

export interface Leaderboard {
  topAnswerers: { uid: string; nickname: string; country: string; count: number }[];
  topStreaks: { uid: string; nickname: string; country: string; streak: number }[];
  topLiked: {
    answerId: string;
    questionId: string;
    nickname: string;
    country: string;
    comment?: string;
    optionId?: OptionId;
    likes: number;
  }[];
  topCountries: { country: string; count: number }[];
  topCities: { key: string; country: string; city: string; count: number }[];
}

/** GET /v1/friend/links item. Never holds the "who did I send it to" label: that stays on the device. */
export interface FriendLink {
  code: string;
  questionId: string;
  /** Already in the requested language. */
  questionText?: string;
  options?: QuestionOption[];
  optionId?: OptionId;
  createdAt?: string;
  guesses: { correct: boolean; same: boolean; createdAt?: string }[];
}
