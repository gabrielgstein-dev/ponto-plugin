import { useCallback, useEffect, useState } from 'react';
import { Toast } from '../Toast';
import { UNLOCK_IDS_KEY, UNLOCK_SIGNAL_KEY } from '../../../application/achievements-manager';
import { SELOS_BY_ID } from '../../../domain/achievements/registry';

/** Monta a mensagem de celebração a partir dos ids desbloqueados. */
export function celebrationMessage(ids: string[]): string | null {
  const selos = ids.map((id) => SELOS_BY_ID[id]).filter(Boolean);
  if (selos.length === 0) return null;
  if (selos.length === 1) return `${selos[0].icone} Conquista: ${selos[0].nome}!`;
  return `🏅 ${selos.length} novas conquistas!`;
}

/** Toast de celebração: escuta o sinal de desbloqueio e limpa ao dispensar. */
export function AchievementCelebration() {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    chrome.storage.local.get([UNLOCK_IDS_KEY]).then((d) => {
      const stored = d[UNLOCK_IDS_KEY] as string[] | undefined;
      if (stored && stored.length) setIds(stored);
    });
    const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !changes[UNLOCK_IDS_KEY]) return;
      const next = changes[UNLOCK_IDS_KEY].newValue as string[] | undefined;
      if (next && next.length) setIds(next);
    };
    chrome.storage.onChanged.addListener(handler);
    return () => chrome.storage.onChanged.removeListener(handler);
  }, []);

  const dismiss = useCallback(() => {
    setIds([]);
    chrome.storage.local.remove([UNLOCK_SIGNAL_KEY, UNLOCK_IDS_KEY]);
  }, []);

  return <Toast message={celebrationMessage(ids)} onDismiss={dismiss} />;
}
