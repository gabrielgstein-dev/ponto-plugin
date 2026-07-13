// Orquestração da gamificação: carrega estado + settings, aplica um reducer
// puro do motor, roda syncUnlocks e persiste. Mutações são SERIALIZADAS (fila)
// pra evitar corrida de read-modify-write quando vários eventos disparam juntos.
// Ver docs/gamificacao.md.

import { ENABLE_MANUAL_PUNCH, ENABLE_META_TIMESHEET } from '../domain/build-flags';
import { DEFAULT_SETTINGS, type Settings } from '../domain/types';
import { activeTrilhas } from '../domain/achievements/registry';
import * as engine from '../domain/achievements/engine';
import type { AchievementsState, DayContext } from '../domain/achievements/types';
import { loadAchievements, saveAchievements } from './achievements-store';

/** Sinais lidos pela UI pra disparar o toast/card de celebração. */
export const UNLOCK_SIGNAL_KEY = 'achievementUnlockedTs';
export const UNLOCK_IDS_KEY = 'achievementUnlockedIds';

export async function loadSettings(): Promise<Settings> {
  const data = await chrome.storage.local.get('pontoSettings');
  return { ...DEFAULT_SETTINGS, ...((data.pontoSettings as Partial<Settings> | null) ?? {}) };
}

function currentFlags(): Record<string, boolean> {
  return { ENABLE_MANUAL_PUNCH, ENABLE_META_TIMESHEET };
}

type Reducer = (state: AchievementsState, ctx: DayContext) => AchievementsState;

async function runMutation(fn: Reducer): Promise<string[]> {
  const [state, settings] = await Promise.all([loadAchievements(), loadSettings()]);
  const ctx: DayContext = { offDays: state.offDays, weekdaysOnly: settings.weekdaysOnly };
  const next = fn(state, ctx);
  const { state: synced, newlyUnlocked } = engine.syncUnlocks(next, activeTrilhas(currentFlags()), Date.now());
  await saveAchievements(synced);
  if (newlyUnlocked.length > 0) {
    await chrome.storage.local.set({ [UNLOCK_SIGNAL_KEY]: Date.now(), [UNLOCK_IDS_KEY]: newlyUnlocked });
  }
  return newlyUnlocked;
}

// Fila que serializa as mutações; um erro numa mutação não trava a próxima.
let queue: Promise<unknown> = Promise.resolve();

function enqueue(fn: Reducer): Promise<string[]> {
  const run = queue.then(() => runMutation(fn));
  queue = run.catch(() => undefined);
  return run;
}

// ---- API pública (uma por evento de domínio) -----------------------------

export const recordDayComplete = (date: string): Promise<string[]> =>
  enqueue((s, ctx) => engine.onDayComplete(s, date, ctx));

export const recordDayFilled = (date: string, filledAtTs: number): Promise<string[]> =>
  enqueue((s, ctx) => engine.onDayFilled(s, date, filledAtTs, ctx));

export const recordRollover = (today: string): Promise<string[]> =>
  enqueue((s, ctx) => engine.onRollover(s, today, ctx));

export const recordInsiXResponded = (respondedAt: Date): Promise<string[]> =>
  enqueue((s) => engine.onInsiXResponded(s, respondedAt));

export const recordPerfectPeriodClose = (): Promise<string[]> =>
  enqueue((s) => engine.onPerfectPeriodClose(s));

export const recordTimesheetPeriodClose = (zeroPending: boolean): Promise<string[]> =>
  enqueue((s) => engine.onTimesheetPeriodClose(s, zeroPending));

export const recordTimesheetEntryFilled = (): Promise<string[]> =>
  enqueue((s) => engine.onTimesheetEntryFilled(s));

export const setOffDay = (date: string, on: boolean): Promise<string[]> =>
  enqueue((s) => (on ? engine.markOffDay(s, date) : engine.unmarkOffDay(s, date)));
