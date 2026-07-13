// Detecção de eventos (pura + testável) que alimenta o achievements-manager.
// O background chama estas funções a partir dos listeners de storage.onChanged
// e da virada de dia (handleDailyReset). Ver docs/gamificacao.md.

import { ENABLE_MANUAL_PUNCH, ENABLE_META_TIMESHEET } from '../domain/build-flags';
import { fmtDate } from '../domain/achievements/engine';
import { getPeriodDates } from './calc-hour-bank';
import { getCurrentTimesheetPeriod } from '../domain/timesheet-period';
import type { InsiXState, PunchState, TimesheetSummary } from '../domain/types';
import {
  loadSettings,
  recordDayComplete,
  recordDayFilled,
  recordInsiXResponded,
  recordPerfectPeriodClose,
  recordRollover,
  recordTimesheetEntryFilled,
  recordTimesheetPeriodClose,
} from './achievements-manager';

export const PONTO_PERIOD_KEY = 'achvLastPontoPeriod';
export const TS_PERIOD_KEY = 'achvLastTsPeriod';

type PunchMap = Record<string, string[]>;

/** Datas que passaram a ter os 4 pontos completos nesta mudança. */
export function newlyCompletedDates(oldP: PunchMap | undefined, newP: PunchMap | undefined): string[] {
  const nw = newP ?? {};
  const od = oldP ?? {};
  const out: string[] = [];
  for (const [date, arr] of Object.entries(nw)) {
    const newLen = arr?.length ?? 0;
    const oldLen = od[date]?.length ?? 0;
    if (newLen >= 4 && oldLen < 4) out.push(date);
  }
  return out.sort();
}

/** Dia de ponto completo = os 4 slots preenchidos (build Insi/Senior). */
export function pontoStateComplete(s: PunchState | null | undefined): boolean {
  return !!(s && s.entrada && s.almoco && s.volta && s.saida);
}

/** Timestamp da nova resposta do Insi X, ou null se não mudou. */
export function insiXJustResponded(
  oldS: InsiXState | null | undefined,
  newS: InsiXState | null | undefined,
): number | null {
  const newAt = newS?.lastRespondedAt ?? null;
  const oldAt = oldS?.lastRespondedAt ?? null;
  return newAt && newAt !== oldAt ? newAt : null;
}

/** Período de timesheet "zerado" = sem entradas PENDING sem observação. */
export function isTimesheetZero(summary: TimesheetSummary | null | undefined): boolean {
  if (!summary || !Array.isArray(summary.entries)) return false;
  return summary.entries.every((e) => !(e.status === 'PENDING' && !e.observation));
}

// ---- Wiring (efeitos) ----------------------------------------------------

export async function onManualPunchesChanged(
  oldP: PunchMap | undefined,
  newP: PunchMap | undefined,
  nowTs: number,
): Promise<void> {
  for (const date of newlyCompletedDates(oldP, newP)) {
    await recordDayComplete(date);
    await recordDayFilled(date, nowTs);
  }
}

/** Build Insi: dia vira completo (4 slots) → registra dia + pontualidade. */
export async function onPontoStateChanged(
  oldS: PunchState | null | undefined,
  newS: PunchState | null | undefined,
  now: Date,
): Promise<void> {
  if (pontoStateComplete(newS) && !pontoStateComplete(oldS)) {
    const date = fmtDate(now);
    await recordDayComplete(date);
    await recordDayFilled(date, now.getTime());
  }
}

export async function onInsiXStateChanged(
  oldS: InsiXState | null | undefined,
  newS: InsiXState | null | undefined,
): Promise<void> {
  const at = insiXJustResponded(oldS, newS);
  if (at) await recordInsiXResponded(new Date(at));
}

export async function onTsMutation(): Promise<void> {
  await recordTimesheetEntryFilled();
}

/**
 * Virada de dia: avalia faltas (onRollover) e detecta fechamento de período
 * (ponto e timesheet) comparando o período de ontem com o marcado.
 */
export async function onDailyRollover(now: Date): Promise<void> {
  const today = fmtDate(now);
  await recordRollover(today);

  if (ENABLE_MANUAL_PUNCH) {
    const settings = await loadSettings();
    const period = getPeriodDates(settings.closingDay, now).start;
    const data = await chrome.storage.local.get(PONTO_PERIOD_KEY);
    const last = data[PONTO_PERIOD_KEY] as string | undefined;
    if (last === undefined) {
      await chrome.storage.local.set({ [PONTO_PERIOD_KEY]: period });
    } else if (last !== period) {
      await recordPerfectPeriodClose();
      await chrome.storage.local.set({ [PONTO_PERIOD_KEY]: period });
    }
  }

  if (ENABLE_META_TIMESHEET) {
    const tsPeriod = getCurrentTimesheetPeriod(0, now);
    const data = await chrome.storage.local.get([TS_PERIOD_KEY, 'timesheetSummaryCache']);
    const last = data[TS_PERIOD_KEY] as string | undefined;
    if (last === undefined) {
      await chrome.storage.local.set({ [TS_PERIOD_KEY]: tsPeriod });
    } else if (last !== tsPeriod) {
      await recordTimesheetPeriodClose(isTimesheetZero(data.timesheetSummaryCache as TimesheetSummary | undefined));
      await chrome.storage.local.set({ [TS_PERIOD_KEY]: tsPeriod });
    }
  }
}
