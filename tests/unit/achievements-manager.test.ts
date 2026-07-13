import { describe, it, expect, beforeEach, vi } from 'vitest';

// Liga as duas famílias de trilhas pra os selos poderem desbloquear no teste.
vi.mock('../../lib/domain/build-flags', () => ({
  ENABLE_MANUAL_PUNCH: true,
  ENABLE_META_TIMESHEET: true,
}));

import {
  recordDayComplete,
  recordInsiXResponded,
  recordTimesheetEntryFilled,
  setOffDay,
  loadSettings,
  UNLOCK_IDS_KEY,
  UNLOCK_SIGNAL_KEY,
} from '../../lib/application/achievements-manager';
import { ACHIEVEMENTS_KEY } from '../../lib/application/achievements-store';
import type { AchievementsState } from '../../lib/domain/achievements/types';
import { mockStorageGet, mockStorageSet } from '../setup/chrome-mock';

let store: Record<string, unknown>;

function wireStatefulStorage() {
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

const achv = (): AchievementsState => store[ACHIEVEMENTS_KEY] as AchievementsState;

beforeEach(() => {
  wireStatefulStorage();
});

describe('achievements-manager — persistência e desbloqueio', () => {
  it('recordDayComplete atualiza ofensiva e contador (caminho feliz)', async () => {
    store.pontoSettings = { weekdaysOnly: true };
    await recordDayComplete('2026-01-05');
    expect(achv().punchStreak.current).toBe(1);
    expect(achv().completeDays.total).toBe(1);
  });

  it('desbloqueia selo ao cruzar o marco e escreve o sinal de celebração', async () => {
    store.pontoSettings = { weekdaysOnly: true };
    await recordDayComplete('2026-01-05');
    await recordDayComplete('2026-01-06');
    const unlocked = await recordDayComplete('2026-01-07'); // 3 dias → ponto-ofensiva-3
    expect(unlocked).toContain('ponto-ofensiva-3');
    expect(store[UNLOCK_IDS_KEY]).toEqual(['ponto-ofensiva-3']);
    expect(typeof store[UNLOCK_SIGNAL_KEY]).toBe('number');
    expect(achv().unlocked['ponto-ofensiva-3']).toBeTypeOf('number');
  });

  it('conquista fácil: o primeiro dia completo já desbloqueia "Primeiro dia perfeito"', async () => {
    store.pontoSettings = { weekdaysOnly: true };
    const unlocked = await recordDayComplete('2026-01-05');
    expect(unlocked).toContain('ponto-marco-1');
    expect(store[UNLOCK_IDS_KEY]).toContain('ponto-marco-1');
  });

  it('não escreve sinal quando o evento não cruza nenhum marco novo', async () => {
    // marca folga não mexe em contadores → nada desbloqueia
    const unlocked = await setOffDay('2026-01-06', true);
    expect(unlocked).toEqual([]);
    expect(store[UNLOCK_IDS_KEY]).toBeUndefined();
  });

  it('mutações concorrentes são serializadas (sem perda de update)', async () => {
    store.pontoSettings = { weekdaysOnly: true };
    await Promise.all([
      recordDayComplete('2026-01-05'),
      recordDayComplete('2026-01-06'),
      recordDayComplete('2026-01-07'),
    ]);
    expect(achv().completeDays.total).toBe(3);
    expect(achv().punchStreak.current).toBe(3);
  });

  it('setOffDay marca e desmarca folga', async () => {
    await setOffDay('2026-01-06', true);
    expect(achv().offDays).toContain('2026-01-06');
    await setOffDay('2026-01-06', false);
    expect(achv().offDays).not.toContain('2026-01-06');
  });

  it('recordInsiXResponded incrementa a ofensiva semanal', async () => {
    await recordInsiXResponded(new Date(2026, 0, 7));
    expect(achv().insiX.current).toBe(1);
    expect(achv().insiX.total).toBe(1);
  });

  it('recordTimesheetEntryFilled incrementa o contador de apontamentos', async () => {
    await recordTimesheetEntryFilled();
    await recordTimesheetEntryFilled();
    expect(achv().tsEntries.total).toBe(2);
  });
});

describe('loadSettings', () => {
  it('retorna defaults quando não há pontoSettings', async () => {
    const s = await loadSettings();
    expect(s.weekdaysOnly).toBe(true); // default
  });

  it('faz merge do que está salvo sobre os defaults', async () => {
    store.pontoSettings = { weekdaysOnly: false, closingDay: 15 };
    const s = await loadSettings();
    expect(s.weekdaysOnly).toBe(false);
    expect(s.closingDay).toBe(15);
    expect(s.jornada).toBe(480); // default preservado
  });
});
