import AsyncStorage from '@react-native-async-storage/async-storage';

import { utcDate } from '@/lib/date';
import type { OptionId } from '@/lib/types';

const K = 'oq:pendingAnswer';
const IDS: readonly string[] = ['a', 'b', 'c', 'd'];

interface Pending {
  questionId: string;
  optionId: OptionId;
  day: string; // UTC day it was saved; expires when the day changes
}

/** Remembers a guest's tapped option on this device only (never sent to the server until the signed-in user submits). */
export async function savePendingAnswer(questionId: string, optionId: OptionId): Promise<void> {
  const v: Pending = { questionId, optionId, day: utcDate() };
  await AsyncStorage.setItem(K, JSON.stringify(v)).catch(() => {});
}

/** Returns the remembered option for this question, or undefined if none / expired / for another question. */
export async function getPendingAnswer(questionId: string): Promise<OptionId | undefined> {
  try {
    const raw = await AsyncStorage.getItem(K);
    if (!raw) return undefined;
    const v = JSON.parse(raw) as Partial<Pending>;
    if (v.day !== utcDate()) {
      await clearPendingAnswer();
      return undefined;
    }
    if (v.questionId !== questionId || !v.optionId || !IDS.includes(v.optionId)) return undefined;
    return v.optionId;
  } catch {
    return undefined;
  }
}

/** True when any non-expired pending answer exists (used by the sign-in screen message). */
export async function hasPendingAnswer(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(K);
    return !!raw && (JSON.parse(raw) as Partial<Pending>).day === utcDate();
  } catch {
    return false;
  }
}

export const clearPendingAnswer = () => AsyncStorage.removeItem(K).catch(() => {});
