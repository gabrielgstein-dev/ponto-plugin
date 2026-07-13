import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../lib/domain/build-flags', () => ({
  ENABLE_MANUAL_PUNCH: true,
  ENABLE_META_TIMESHEET: true,
}));

import {
  newlyCompletedDates,
  insiXJustResponded,
  isTimesheetZero,
  pontoStateComplete,
  onManualPunchesChanged,
  onInsiXStateChanged,
  onPontoStateChanged,
  onTsMutation,
  onDailyRollover,
  PONTO_PERIOD_KEY,
  TS_PERIOD_KEY,
} from '../../lib/application/achievements-triggers';
import type { PunchState } from '../../lib/domain/types';
import { ACHIEVEMENTS_KEY } from '../../lib/application/achievements-store';
import type { AchievementsState } from '../../lib/domain/achievements/types';
import type { TimesheetSummary } from '../../lib/domain/types';
import { mockStorageGet, mockStorageSet } from '../setup/chrome-mock';

let store: Record<string, unknown>;
function wire() {
  store = {};
  mockStorageGet.mockImplementation((keys: string | string[]) => {
    const arr = Array.isArray(keys) ? keys : [keys];
    const out: Record<string, unknown> = {};
    for (const k of arr) if (k in store) out[k] = store[k];
    return Promise.resolve(out);
  });
  mockStorageSet.mockImplementation((obj: Record<string, unknown>) => {
    Object.assign(store, obj);
    return Promise.resolve();
  });
}
const achv = () => store[ACHIEVEMENTS_KEY] as AchievementsState;
beforeEach(wire);

describe('detecção pura', () => {
  it('newlyCompletedDates: só datas que cruzaram de <4 pra >=4', () => {
    expect(newlyCompletedDates({ d: ['1', '2', '3'] }, { d: ['1', '2', '3', '4'] })).toEqual(['d']);
    expect(newlyCompletedDates({ d: ['1', '2', '3', '4'] }, { d: ['1', '2', '3', '4', '5'] })).toEqual([]);
    expect(newlyCompletedDates(undefined, { a: ['1', '2', '3', '4'], b: ['1', '2'] })).toEqual(['a']);
    expect(newlyCompletedDates(undefined, undefined)).toEqual([]);
  });

  it('newlyCompletedDates: retorna ordenado', () => {
    expect(newlyCompletedDates(undefined, {
      '2026-01-07': ['1', '2', '3', '4'],
      '2026-01-05': ['1', '2', '3', '4'],
    })).toEqual(['2026-01-05', '2026-01-07']);
  });

  it('insiXJustResponded: novo timestamp ou null', () => {
    expect(insiXJustResponded({ lastRespondedAt: 1, lastRespondedWeekKey: 'a' }, { lastRespondedAt: 2, lastRespondedWeekKey: 'b' })).toBe(2);
    expect(insiXJustResponded({ lastRespondedAt: 2, lastRespondedWeekKey: 'b' }, { lastRespondedAt: 2, lastRespondedWeekKey: 'b' })).toBeNull();
    expect(insiXJustResponded(undefined, undefined)).toBeNull();
    expect(insiXJustResponded(null, { lastRespondedAt: null, lastRespondedWeekKey: null })).toBeNull();
  });

  it('isTimesheetZero: true só quando não há PENDING sem observação', () => {
    const mk = (entries: Partial<TimesheetSummary['entries'][number]>[]): TimesheetSummary =>
      ({ period: '2026-01', pendingHours: 0, approvedHours: 0, reprovedHours: 0, totalReportedHours: 0, entries: entries as TimesheetSummary['entries'] });
    expect(isTimesheetZero(mk([{ status: 'APPROVED', observation: null }]))).toBe(true);
    expect(isTimesheetZero(mk([{ status: 'PENDING', observation: 'ok' }]))).toBe(true);
    expect(isTimesheetZero(mk([{ status: 'PENDING', observation: null }]))).toBe(false);
    expect(isTimesheetZero(mk([{ status: 'PENDING', observation: '' }]))).toBe(false);
    expect(isTimesheetZero(null)).toBe(false);
    expect(isTimesheetZero(undefined)).toBe(false);
  });
});

describe('wiring de eventos', () => {
  it('onManualPunchesChanged: dia completo → ofensiva + pontualidade', async () => {
    store.pontoSettings = { weekdaysOnly: true };
    const day = '2026-01-05';
    const nowTs = new Date(2026, 0, 5, 20).getTime(); // no prazo
    await onManualPunchesChanged({ [day]: ['1', '2', '3'] }, { [day]: ['1', '2', '3', '4'] }, nowTs);
    expect(achv().punchStreak.current).toBe(1);
    expect(achv().completeDays.total).toBe(1);
    expect(achv().punctuality.current).toBe(1);
  });

  it('onInsiXStateChanged: resposta nova incrementa; sem mudança é no-op', async () => {
    const at = new Date(2026, 0, 7).getTime();
    await onInsiXStateChanged(null, { lastRespondedAt: at, lastRespondedWeekKey: 'w' });
    expect(achv().insiX.total).toBe(1);
    const before = achv().insiX.total;
    await onInsiXStateChanged({ lastRespondedAt: at, lastRespondedWeekKey: 'w' }, { lastRespondedAt: at, lastRespondedWeekKey: 'w' });
    expect(achv().insiX.total).toBe(before);
  });

  it('onTsMutation: incrementa apontamentos', async () => {
    await onTsMutation();
    expect(achv().tsEntries.total).toBe(1);
  });
});

describe('ponto no build Insi (via pontoState)', () => {
  const full: PunchState = { entrada: '08:00', almoco: '12:00', volta: '13:00', saida: '17:00' };
  const partial: PunchState = { entrada: '08:00', almoco: '12:00', volta: null, saida: null };

  it('pontoStateComplete só com os 4 slots', () => {
    expect(pontoStateComplete(full)).toBe(true);
    expect(pontoStateComplete(partial)).toBe(false);
    expect(pontoStateComplete(null)).toBe(false);
    expect(pontoStateComplete(undefined)).toBe(false);
  });

  it('onPontoStateChanged: transição pra completo registra dia + pontualidade', async () => {
    store.pontoSettings = { weekdaysOnly: true };
    await onPontoStateChanged(partial, full, new Date(2026, 0, 5, 17, 30));
    expect(achv().punchStreak.current).toBe(1);
    expect(achv().completeDays.total).toBe(1);
    expect(achv().punctuality.current).toBe(1);
  });

  it('onPontoStateChanged: sem transição (já estava completo) é no-op', async () => {
    store.pontoSettings = { weekdaysOnly: true };
    await onPontoStateChanged(full, full, new Date(2026, 0, 5, 17, 30));
    expect(store[ACHIEVEMENTS_KEY]).toBeUndefined(); // nada gravado
  });
});

describe('onDailyRollover — virada e fechamento de período', () => {
  it('primeira virada só ancora os períodos (sem fechar)', async () => {
    store.pontoSettings = { weekdaysOnly: true, closingDay: 28 };
    await onDailyRollover(new Date(2026, 0, 15));
    expect(store[PONTO_PERIOD_KEY]).toBeDefined();
    expect(store[TS_PERIOD_KEY]).toBe('2026-01');
    expect(achv().perfectPeriod.total).toBe(0);
  });

  it('virada em novo período fecha ponto (limpo) e timesheet', async () => {
    store.pontoSettings = { weekdaysOnly: true, closingDay: 28 };
    store.timesheetSummaryCache = {
      period: '2026-01', pendingHours: 0, approvedHours: 0, reprovedHours: 0, totalReportedHours: 0,
      entries: [{ status: 'APPROVED', observation: 'x' }],
    };
    await onDailyRollover(new Date(2026, 1, 24)); // ancora (período jan29–fev28)
    // Simula período limpo: sem faltas pendentes até a véspera da virada.
    (achv().punchStreak as { lastEvalDate: string }).lastEvalDate = '2026-03-01';
    await onDailyRollover(new Date(2026, 2, 2)); // vira pro período mar (start mar-01)
    expect(achv().perfectPeriod.total).toBe(1); // período limpo virou perfeito
    expect(achv().tsZero.total).toBe(1); // timesheet zerado
    expect(store[TS_PERIOD_KEY]).toBe('2026-03');
  });

  it('período com faltas NÃO vira perfeito (caminho alternativo)', async () => {
    store.pontoSettings = { weekdaysOnly: true, closingDay: 28 };
    await onDailyRollover(new Date(2026, 0, 15)); // ancora
    await onDailyRollover(new Date(2026, 1, 15)); // mês inteiro sem bater → sujo
    expect(achv().perfectPeriod.total).toBe(0);
  });
});
