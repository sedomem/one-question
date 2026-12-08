import type { OptionId } from '@/lib/types';

const shared = {
  primary: '#3CAFF6',
  primaryDeep: '#1478D4',
  accent: '#FFB547',
  success: '#2FD27A',
  danger: '#FF5A5F',
  onPrimary: '#FFFFFF',
};

export const dark = {
  ...shared,
  bg: '#0B1420',
  surface: '#132233',
  surface2: '#1B2E44',
  border: 'rgba(255,255,255,0.08)',
  text: '#F2F6FA',
  text2: '#A9B8C8',
  text3: '#6E8094',
  overlay: 'rgba(5,10,16,0.6)',
  mapEmpty: '#22374F',
};

export const light: typeof dark = {
  ...shared,
  primary: '#1478D4', // deeper blue keeps AA contrast on light backgrounds
  bg: '#F5F8FB',
  surface: '#FFFFFF',
  surface2: '#EDF2F7',
  border: 'rgba(11,20,32,0.08)',
  text: '#0B1420',
  text2: '#4A5B6E',
  text3: '#7C8DA0',
  overlay: 'rgba(11,20,32,0.35)',
  mapEmpty: '#D7E1EB',
};

export type Colors = typeof dark;

export const optionColors: Record<OptionId, string> = {
  a: '#3CAFF6',
  b: '#FF8A5B',
  c: '#9B7BFF',
  d: '#2FD27A',
};

export const radius = { card: 16, control: 12, pill: 999 };
export const space = (n: number) => n * 4;

export const type = {
  display: { fontSize: 30, lineHeight: 37, fontWeight: '800' as const, letterSpacing: -0.4 },
  hero: { fontSize: 26, lineHeight: 32, fontWeight: '800' as const },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const },
  h3: { fontSize: 17, lineHeight: 22, fontWeight: '700' as const },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '500' as const },
  tiny: { fontSize: 11, lineHeight: 14, fontWeight: '600' as const },
};
