// Motor de gamificação — reducers PUROS. Não usa Date.now()/new Date() sem
// argumento; todas as datas entram como parâmetro (determinismo p/ testes).
// Ver docs/gamificacao.md.

import { isWeekend, padZero } from '../time-utils';
import { getIsoWeekKey } from '../insi-x-status';
import type {
  AchievementsState,
  DayContext,
  PeriodicStreakState,
  StreakState,
  Trilha,
} from './types';
import { ACHIEVEMENTS_VERSION } from './types';

/** Ganha +1 freeze a cada N dias completos. */
export const FREEZE_EARN_EVERY = 7;
/** Máximo de freezes acumulados. */
export const FREEZE_CAP = 2;

// ---- Helpers de data ('YYYY-MM-DD') --------------------------------------

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${padZero(d.getMonth() + 1)}-${padZero(d.getDate())}`;
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return fmtDate(d);
}

/** Dia esperado = dia útil (respeita weekdaysOnly) que não é folga marcada. */
export function isWorkday(s: string, ctx: DayContext): boolean {
  if (ctx.weekdaysOnly && isWeekend(parseDate(s))) return false;
  if (ctx.offDays.includes(s)) return false;
  return true;
}

/** Dias esperados em (afterExclusive, throughInclusive]. Vazio sem baseline. */
export function expectedWorkdays(
  afterExclusive: string | null,
  throughInclusive: string,
  ctx: DayContext,
): string[] {
  if (!afterExclusive) return [];
  const out: string[] = [];
  let cur = addDays(afterExclusive, 1);
  while (cur <= throughInclusive) {
    // comparação lexicográfica de YYYY-MM-DD é cronológica
    if (isWorkday(cur, ctx)) out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

function previousWorkday(date: string, ctx: DayContext): string | null {
  let cur = addDays(date, -1);
  for (let i = 0; i < 31; i++) {
    if (isWorkday(cur, ctx)) return cur;
    cur = addDays(cur, -1);
  }
  return null;
}

// ---- Estado inicial ------------------------------------------------------

export function createInitialState(): AchievementsState {
  return {
    version: ACHIEVEMENTS_VERSION,
    punchStreak: { current: 0, longest: 0, lastCompleteDate: null, lastEvalDate: null, freezes: 0, freezeProgress: 0 },
    punctuality: { current: 0, longest: 0, lastOnTimeDate: null },
    perfectPeriod: { current: 0, longest: 0, total: 0, currentClean: true },
    completeDays: { total: 0 },
    insiX: { current: 0, longest: 0, total: 0, lastWeekKey: null, earlyCurrent: 0, earlyLongest: 0 },
    tsZero: { current: 0, longest: 0, total: 0, currentClean: true },
    tsEntries: { total: 0 },
    unlocked: {},
    offDays: [],
  };
}

// ---- Ofensiva de ponto (streak + freeze) ---------------------------------

interface MissResolution {
  current: number;
  freezes: number;
  freezeProgress: number;
  broken: boolean;
}

/** Consome um freeze por falta; sem freeze, quebra a ofensiva. */
function resolveMisses(s: StreakState, missCount: number): MissResolution {
  let { current, freezes, freezeProgress } = s;
  for (let i = 0; i < missCount; i++) {
    if (freezes > 0) {
      freezes -= 1;
    } else {
      return { current: 0, freezes: 0, freezeProgress: 0, broken: true };
    }
  }
  return { current, freezes, freezeProgress, broken: false };
}

function markPerfectPeriodDirty(state: AchievementsState): AchievementsState {
  if (!state.perfectPeriod.currentClean) return state;
  return { ...state, perfectPeriod: { ...state.perfectPeriod, currentClean: false } };
}

/** Um dia útil atingiu os 4 pontos completos. */
export function onDayComplete(state: AchievementsState, date: string, ctx: DayContext): AchievementsState {
  const s = state.punchStreak;

  // Preenchimento retroativo: conta no acumulado, não mexe na ofensiva
  // (reparo retroativo de streak está fora do escopo da v1).
  if (s.lastCompleteDate !== null && date <= s.lastCompleteDate) {
    if (date === s.lastCompleteDate) return state; // idempotente
    return { ...state, completeDays: { total: state.completeDays.total + 1 } };
  }

  const misses = expectedWorkdays(s.lastEvalDate, addDays(date, -1), ctx);
  const r = resolveMisses(s, misses.length);

  const current = r.current + 1;
  let freezeProgress = r.freezeProgress + 1;
  let freezes = r.freezes;
  if (freezeProgress >= FREEZE_EARN_EVERY) {
    freezeProgress -= FREEZE_EARN_EVERY;
    freezes = Math.min(FREEZE_CAP, freezes + 1);
  }

  const punchStreak: StreakState = {
    current,
    longest: Math.max(s.longest, current),
    lastCompleteDate: date,
    lastEvalDate: date,
    freezes,
    freezeProgress,
  };

  let next: AchievementsState = {
    ...state,
    punchStreak,
    completeDays: { total: state.completeDays.total + 1 },
  };
  if (misses.length > 0) next = markPerfectPeriodDirty(next);
  return next;
}

/** Virada do dia: avalia faltas até ontem e consome freeze / quebra. */
export function onRollover(state: AchievementsState, today: string, ctx: DayContext): AchievementsState {
  const s = state.punchStreak;
  const yesterday = addDays(today, -1);

  if (!s.lastEvalDate) {
    // sem baseline: só ancora, sem penalizar
    return { ...state, punchStreak: { ...s, lastEvalDate: yesterday } };
  }

  const misses = expectedWorkdays(s.lastEvalDate, yesterday, ctx);
  if (misses.length === 0) {
    return { ...state, punchStreak: { ...s, lastEvalDate: yesterday } };
  }

  const r = resolveMisses(s, misses.length);
  const punchStreak: StreakState = {
    ...s,
    current: r.current,
    freezes: r.freezes,
    freezeProgress: r.freezeProgress,
    lastEvalDate: yesterday,
  };
  return markPerfectPeriodDirty({ ...state, punchStreak });
}

// ---- Ofensiva de pontualidade (≤24h) -------------------------------------

/** Prazo: fim do dia seguinte ao dia trabalhado (24h após o dia acabar). */
export function isOnTime(date: string, filledAtTs: number): boolean {
  const deadline = parseDate(addDays(date, 2)).getTime();
  return filledAtTs < deadline;
}

export function onDayFilled(
  state: AchievementsState,
  date: string,
  filledAtTs: number,
  ctx: DayContext,
): AchievementsState {
  const p = state.punctuality;
  if (p.lastOnTimeDate === date) return state; // idempotente

  if (!isOnTime(date, filledAtTs)) {
    return { ...state, punctuality: { ...p, current: 0 } };
  }

  const contiguous = p.lastOnTimeDate !== null && p.lastOnTimeDate === previousWorkday(date, ctx);
  const current = contiguous ? p.current + 1 : 1;
  return {
    ...state,
    punctuality: { current, longest: Math.max(p.longest, current), lastOnTimeDate: date },
  };
}

// ---- Ofensiva semanal (Insi X) -------------------------------------------

export function onInsiXResponded(state: AchievementsState, respondedAt: Date): AchievementsState {
  const w = state.insiX;
  const weekKey = getIsoWeekKey(respondedAt);
  if (w.lastWeekKey === weekKey) return state; // já contou essa semana

  const prevWeek = new Date(respondedAt.getFullYear(), respondedAt.getMonth(), respondedAt.getDate() - 7);
  const contiguous = w.lastWeekKey !== null && w.lastWeekKey === getIsoWeekKey(prevWeek);
  const current = contiguous ? w.current + 1 : 1;

  const early = respondedAt.getDay() === 2; // terça = adiantado (antes da quarta)
  const earlyCurrent = early ? (contiguous ? w.earlyCurrent + 1 : 1) : 0;

  return {
    ...state,
    insiX: {
      current,
      longest: Math.max(w.longest, current),
      total: w.total + 1,
      lastWeekKey: weekKey,
      earlyCurrent,
      earlyLongest: Math.max(w.earlyLongest, earlyCurrent),
    },
  };
}

// ---- Períodos ------------------------------------------------------------

function closePeriodic(ps: PeriodicStreakState, clean: boolean): PeriodicStreakState {
  if (!clean) return { current: 0, longest: ps.longest, total: ps.total, currentClean: true };
  const current = ps.current + 1;
  return { current, longest: Math.max(ps.longest, current), total: ps.total + 1, currentClean: true };
}

/** Fecha o período de ponto: perfeito só se ficou limpo (sem faltas/freeze). */
export function onPerfectPeriodClose(state: AchievementsState): AchievementsState {
  return { ...state, perfectPeriod: closePeriodic(state.perfectPeriod, state.perfectPeriod.currentClean) };
}

/** Fecha o período fiscal do timesheet: zerado = sem pendências sem observação. */
export function onTimesheetPeriodClose(state: AchievementsState, zeroPending: boolean): AchievementsState {
  return { ...state, tsZero: closePeriodic(state.tsZero, zeroPending) };
}

/** Uma entrada de timesheet foi preenchida (contador cumulativo). */
export function onTimesheetEntryFilled(state: AchievementsState): AchievementsState {
  return { ...state, tsEntries: { total: state.tsEntries.total + 1 } };
}

// ---- Folga manual --------------------------------------------------------

export function markOffDay(state: AchievementsState, date: string): AchievementsState {
  if (state.offDays.includes(date)) return state;
  return { ...state, offDays: [...state.offDays, date].sort() };
}

export function unmarkOffDay(state: AchievementsState, date: string): AchievementsState {
  if (!state.offDays.includes(date)) return state;
  return { ...state, offDays: state.offDays.filter((d) => d !== date) };
}

// ---- Desbloqueio de selos ------------------------------------------------

/**
 * Percorre as trilhas e desbloqueia selos cujo valor atingiu o marco.
 * Idempotente: selo já desbloqueado nunca é reescrito (é permanente).
 */
export function syncUnlocks(
  state: AchievementsState,
  trilhas: Trilha[],
  at: number,
): { state: AchievementsState; newlyUnlocked: string[] } {
  const newlyUnlocked: string[] = [];
  let unlocked = state.unlocked;
  for (const t of trilhas) {
    const value = t.valueOf(state);
    for (const selo of t.selos) {
      if (value >= selo.marco && unlocked[selo.id] === undefined) {
        if (unlocked === state.unlocked) unlocked = { ...state.unlocked };
        unlocked[selo.id] = at;
        newlyUnlocked.push(selo.id);
      }
    }
  }
  if (newlyUnlocked.length === 0) return { state, newlyUnlocked };
  return { state: { ...state, unlocked }, newlyUnlocked };
}
