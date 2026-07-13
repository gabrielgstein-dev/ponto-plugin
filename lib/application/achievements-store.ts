// Persistência do estado de gamificação.
// - chrome.storage.local = fonte primária (rápida, mas APAGADA ao desinstalar).
// - chrome.storage.sync  = backup na conta Google que SOBREVIVE a remover+
//   reinstalar o plugin (quando o usuário está logado no Chrome com sync).
// Ver docs/gamificacao.md.

import { createInitialState } from '../domain/achievements/engine';
import { ACHIEVEMENTS_VERSION, type AchievementsState } from '../domain/achievements/types';

export const ACHIEVEMENTS_KEY = 'achievements';

/**
 * Mescla dois estados SEM NUNCA perder progresso:
 *  - valores monotônicos (longest/total) → o MAIOR dos dois;
 *  - selos desbloqueados → UNIÃO (conquista é permanente; mantém o timestamp
 *    mais antigo = data real da 1ª conquista);
 *  - offDays → união;
 *  - campos voláteis da ofensiva (current, freezes, datas) → do lado com
 *    ATIVIDADE MAIS RECENTE (maior lastEvalDate/lastCompleteDate). Assim, ao
 *    reinstalar, o estado zerado local cede pro backup do sync.
 */
export function mergeAchievements(a: AchievementsState, b: AchievementsState): AchievementsState {
  const recency = (s: AchievementsState) => s.punchStreak.lastEvalDate ?? s.punchStreak.lastCompleteDate ?? '';
  const base = recency(a) >= recency(b) ? a : b; // base dos campos voláteis
  const mx = (x: number, y: number) => (x > y ? x : y);

  const unlocked: Record<string, number> = { ...a.unlocked };
  for (const [id, ts] of Object.entries(b.unlocked)) {
    unlocked[id] = id in unlocked ? Math.min(unlocked[id], ts) : ts;
  }

  return {
    version: mx(a.version, b.version),
    punchStreak: { ...base.punchStreak, longest: mx(a.punchStreak.longest, b.punchStreak.longest) },
    punctuality: { ...base.punctuality, longest: mx(a.punctuality.longest, b.punctuality.longest) },
    perfectPeriod: {
      ...base.perfectPeriod,
      longest: mx(a.perfectPeriod.longest, b.perfectPeriod.longest),
      total: mx(a.perfectPeriod.total, b.perfectPeriod.total),
    },
    completeDays: { total: mx(a.completeDays.total, b.completeDays.total) },
    insiX: {
      ...base.insiX,
      longest: mx(a.insiX.longest, b.insiX.longest),
      total: mx(a.insiX.total, b.insiX.total),
      earlyLongest: mx(a.insiX.earlyLongest, b.insiX.earlyLongest),
    },
    tsZero: {
      ...base.tsZero,
      longest: mx(a.tsZero.longest, b.tsZero.longest),
      total: mx(a.tsZero.total, b.tsZero.total),
    },
    tsEntries: { total: mx(a.tsEntries.total, b.tsEntries.total) },
    unlocked,
    offDays: [...new Set([...a.offDays, ...b.offDays])].sort(),
  };
}

/** Espelha no sync (best-effort — quota/offline/sem sync não pode quebrar o save). */
async function mirrorToSync(state: AchievementsState): Promise<void> {
  try {
    if (chrome.storage.sync) await chrome.storage.sync.set({ [ACHIEVEMENTS_KEY]: state });
  } catch {
    /* sem sync disponível → o local segue como fonte primária */
  }
}

/** Normaliza um blob cru contra os defaults (forward-compat p/ campos novos). */
export function normalizeAchievements(raw: Partial<AchievementsState> | null | undefined): AchievementsState {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    version: ACHIEVEMENTS_VERSION,
    punchStreak: { ...base.punchStreak, ...raw.punchStreak },
    punctuality: { ...base.punctuality, ...raw.punctuality },
    perfectPeriod: { ...base.perfectPeriod, ...raw.perfectPeriod },
    completeDays: { ...base.completeDays, ...raw.completeDays },
    insiX: { ...base.insiX, ...raw.insiX },
    tsZero: { ...base.tsZero, ...raw.tsZero },
    tsEntries: { ...base.tsEntries, ...raw.tsEntries },
    unlocked: { ...(raw.unlocked ?? {}) },
    offDays: Array.isArray(raw.offDays) ? [...raw.offDays] : [],
  };
}

export async function loadAchievements(): Promise<AchievementsState> {
  const data = await chrome.storage.local.get([ACHIEVEMENTS_KEY]);
  return normalizeAchievements(data[ACHIEVEMENTS_KEY] as Partial<AchievementsState> | null | undefined);
}

export async function saveAchievements(state: AchievementsState): Promise<void> {
  await chrome.storage.local.set({ [ACHIEVEMENTS_KEY]: state });
  await mirrorToSync(state); // backup pra sobreviver a reinstalar
}

/**
 * Restaura/mescla com o backup do sync. Chamada no init (onInstalled/onStartup).
 * Cenário reinstalar: o local volta zerado e o sync guarda a ofensiva/conquistas
 * → o merge traz tudo de volta. Idempotente: sem backup, devolve o local intacto.
 */
export async function restoreAchievementsFromSync(): Promise<AchievementsState> {
  const local = await loadAchievements();
  let remoteRaw: unknown;
  try {
    if (chrome.storage.sync) {
      remoteRaw = (await chrome.storage.sync.get([ACHIEVEMENTS_KEY]))[ACHIEVEMENTS_KEY];
    }
  } catch {
    return local; // sync indisponível → nada a restaurar
  }
  if (remoteRaw === undefined || remoteRaw === null) return local;

  const merged = mergeAchievements(local, normalizeAchievements(remoteRaw as Partial<AchievementsState>));
  await chrome.storage.local.set({ [ACHIEVEMENTS_KEY]: merged });
  await mirrorToSync(merged);
  return merged;
}
