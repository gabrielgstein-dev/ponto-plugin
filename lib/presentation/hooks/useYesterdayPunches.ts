import { useState, useEffect } from 'react';
import { company } from '#company/providers';
import { ENABLE_YESTERDAY, ENABLE_SENIOR_INTEGRATION } from '../../domain/build-flags';

export function useYesterdayPunches(): string[] {
  const [times, setTimes] = useState<string[]>([]);

  useEffect(() => {
    if (!ENABLE_YESTERDAY || !ENABLE_SENIOR_INTEGRATION) return;
    company.getYesterdayPunches?.().then(setTimes).catch(() => {});
  }, []);

  return times;
}
