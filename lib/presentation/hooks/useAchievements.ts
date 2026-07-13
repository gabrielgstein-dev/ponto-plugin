import { useEffect, useState } from 'react';
import { loadAchievements } from '../../application/achievements-store';
import type { AchievementsState } from '../../domain/achievements/types';

/** Carrega o estado de gamificação e reage a mudanças na chave `achievements`. */
export function useAchievements(): { state: AchievementsState | null } {
  const [state, setState] = useState<AchievementsState | null>(null);

  useEffect(() => {
    loadAchievements().then(setState);
    const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !changes.achievements) return;
      loadAchievements().then(setState);
    };
    chrome.storage.onChanged.addListener(handler);
    return () => chrome.storage.onChanged.removeListener(handler);
  }, []);

  return { state };
}
