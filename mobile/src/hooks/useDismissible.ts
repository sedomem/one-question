import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { utcDate } from '@/lib/date';
import { cardAllowed } from '@/lib/guestLogic';

/** Card the user can close; it comes back after `days` days. Hidden until storage has been read. */
export function useDismissible(id: string, days: number): [visible: boolean, dismiss: () => void] {
  const key = `oq:card:${id}`;
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(key)
      .then((v) => setVisible(cardAllowed(v, utcDate(), days)))
      .catch(() => setVisible(true));
  }, [key, days]);
  const dismiss = useCallback(() => {
    setVisible(false);
    AsyncStorage.setItem(key, utcDate()).catch(() => {});
  }, [key]);
  return [visible, dismiss];
}
