import { describe, it, expect, beforeEach } from 'vitest';
import {
  normalizeAchievements,
  loadAchievements,
  saveAchievements,
  ACHIEVEMENTS_KEY,
} from '../../lib/application/achievements-store';
import { createInitialState } from '../../lib/domain/achievements/engine';
import { ACHIEVEMENTS_VERSION } from '../../lib/domain/achievements/types';
import { mockStorageGet, mockStorageSet } from '../setup/chrome-mock';

describe('normalizeAchievements', () => {
  it('null/undefined → estado inicial', () => {
    expect(normalizeAchievements(null)).toEqual(createInitialState());
    expect(normalizeAchievements(undefined)).toEqual(createInitialState());
  });

  it('não-objeto → estado inicial (defensivo)', () => {
    expect(normalizeAchievements('lixo' as unknown as null)).toEqual(createInitialState());
    expect(normalizeAchievements(42 as unknown as null)).toEqual(createInitialState());
  });

  it('força a versão corrente mesmo se o blob vier com outra', () => {
    const out = normalizeAchievements({ version: 999 });
    expect(out.version).toBe(ACHIEVEMENTS_VERSION);
  });

  it('faz merge de campos parciais sobre os defaults (forward-compat)', () => {
    const out = normalizeAchievements({ punchStreak: { current: 5 } as never });
    expect(out.punchStreak.current).toBe(5);
    expect(out.punchStreak.freezes).toBe(0); // default preservado
    expect(out.punctuality).toEqual(createInitialState().punctuality);
  });

  it('preserva unlocked e offDays; ignora offDays não-array', () => {
    const out = normalizeAchievements({ unlocked: { x: 1 }, offDays: ['2026-01-01'] });
    expect(out.unlocked).toEqual({ x: 1 });
    expect(out.offDays).toEqual(['2026-01-01']);
    const bad = normalizeAchievements({ offDays: 'nope' as unknown as string[] });
    expect(bad.offDays).toEqual([]);
  });
});

describe('loadAchievements / saveAchievements', () => {
  beforeEach(() => {
    mockStorageGet.mockResolvedValue({});
    mockStorageSet.mockResolvedValue(undefined);
  });

  it('load sem chave retorna estado inicial', async () => {
    expect(await loadAchievements()).toEqual(createInitialState());
    expect(mockStorageGet).toHaveBeenCalledWith([ACHIEVEMENTS_KEY]);
  });

  it('load normaliza o blob persistido', async () => {
    mockStorageGet.mockResolvedValue({ [ACHIEVEMENTS_KEY]: { completeDays: { total: 9 } } });
    const s = await loadAchievements();
    expect(s.completeDays.total).toBe(9);
    expect(s.version).toBe(ACHIEVEMENTS_VERSION);
  });

  it('save grava sob a chave achievements', async () => {
    const s = createInitialState();
    await saveAchievements(s);
    expect(mockStorageSet).toHaveBeenCalledWith({ [ACHIEVEMENTS_KEY]: s });
  });
});
