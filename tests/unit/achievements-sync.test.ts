// Persistência que SOBREVIVE a remover+reinstalar o plugin: espelho em
// chrome.storage.sync + merge que nunca perde ofensiva/conquistas.

import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../lib/domain/build-flags', () => ({
  ENABLE_ACHIEVEMENTS: true,
}));

import { createInitialState } from '../../lib/domain/achievements/engine';
import type { AchievementsState } from '../../lib/domain/achievements/types';
import {
  mergeAchievements,
  saveAchievements,
  restoreAchievementsFromSync,
  ACHIEVEMENTS_KEY,
} from '../../lib/application/achievements-store';
import { restoreAchievementsIfEnabled } from '../../lib/application/install-init';
import {
  mockStorageGet,
  mockStorageSet,
  mockSyncGet,
  mockSyncSet,
} from '../setup/chrome-mock';

const init = createInitialState();
const withStreak = (over: Partial<AchievementsState['punchStreak']>): AchievementsState['punchStreak'] => ({
  ...init.punchStreak,
  ...over,
});

describe('mergeAchievements — nunca perde progresso', () => {
  it('pega o MAIOR nos monotônicos e a UNIÃO nos selos (timestamp mais antigo)', () => {
    const a: AchievementsState = {
      ...createInitialState(),
      punchStreak: withStreak({ longest: 30, current: 5, lastEvalDate: '2026-05-10', lastCompleteDate: '2026-05-10' }),
      completeDays: { total: 50 },
      unlocked: { x: 100 },
    };
    const b: AchievementsState = {
      ...createInitialState(),
      punchStreak: withStreak({ longest: 10, current: 99, lastEvalDate: '2026-05-01' }),
      completeDays: { total: 80 },
      unlocked: { x: 50, y: 200 },
    };
    const m = mergeAchievements(a, b);
    expect(m.punchStreak.longest).toBe(30); // max
    expect(m.completeDays.total).toBe(80); // max
    expect(m.unlocked).toEqual({ x: 50, y: 200 }); // união; x mantém o ts mais antigo
    expect(m.punchStreak.current).toBe(5); // volátil vem do lado mais recente (a: 05-10)
  });

  it('os monotônicos independem da ordem dos argumentos', () => {
    const a: AchievementsState = { ...createInitialState(), completeDays: { total: 200 }, insiX: { ...init.insiX, longest: 9 } };
    const b: AchievementsState = { ...createInitialState(), completeDays: { total: 40 }, insiX: { ...init.insiX, longest: 52 } };
    const ab = mergeAchievements(a, b);
    const ba = mergeAchievements(b, a);
    expect(ab.completeDays.total).toBe(200);
    expect(ba.completeDays.total).toBe(200);
    expect(ab.insiX.longest).toBe(52);
    expect(ba.insiX.longest).toBe(52);
  });

  it('reinstalar (local zerado) adota a ofensiva e os selos do backup', () => {
    const fresh = createInitialState();
    const backup: AchievementsState = {
      ...createInitialState(),
      punchStreak: withStreak({ current: 42, longest: 60, lastEvalDate: '2026-06-20', lastCompleteDate: '2026-06-20' }),
      completeDays: { total: 120 },
      unlocked: { 'ponto-ofensiva-30': 1 },
    };
    const m = mergeAchievements(fresh, backup);
    expect(m.punchStreak.current).toBe(42); // volátil do backup (mais recente que o zerado)
    expect(m.punchStreak.longest).toBe(60);
    expect(m.completeDays.total).toBe(120);
    expect(m.unlocked['ponto-ofensiva-30']).toBe(1);
  });

  it('offDays viram união ordenada', () => {
    const a = { ...createInitialState(), offDays: ['2026-01-02', '2026-01-01'] };
    const b = { ...createInitialState(), offDays: ['2026-01-02', '2026-01-03'] };
    expect(mergeAchievements(a, b).offDays).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
  });
});

describe('saveAchievements — espelha no sync', () => {
  it('grava no local E no sync', async () => {
    const s = { ...createInitialState(), completeDays: { total: 7 } };
    await saveAchievements(s);
    expect(mockStorageSet).toHaveBeenCalledWith({ [ACHIEVEMENTS_KEY]: s });
    expect(mockSyncSet).toHaveBeenCalledWith({ [ACHIEVEMENTS_KEY]: s });
  });

  it('se o sync falhar (quota/offline), o save NÃO quebra e o local persiste', async () => {
    mockSyncSet.mockRejectedValue(new Error('QUOTA_BYTES_PER_ITEM'));
    const s = { ...createInitialState(), completeDays: { total: 1 } };
    await expect(saveAchievements(s)).resolves.toBeUndefined();
    expect(mockStorageSet).toHaveBeenCalledWith({ [ACHIEVEMENTS_KEY]: s });
  });
});

describe('restoreAchievementsFromSync — sobrevive ao reinstalar', () => {
  it('local zerado + backup no sync → restaura ofensiva e conquistas', async () => {
    mockStorageGet.mockResolvedValue({}); // reinstalado: local sem achievements
    const backup: AchievementsState = {
      ...createInitialState(),
      punchStreak: withStreak({ current: 42, longest: 60, lastEvalDate: '2026-06-20', lastCompleteDate: '2026-06-20' }),
      completeDays: { total: 120 },
      unlocked: { 'ponto-ofensiva-30': 111, 'ponto-marco-100': 222 },
    };
    mockSyncGet.mockResolvedValue({ [ACHIEVEMENTS_KEY]: backup });

    const restored = await restoreAchievementsFromSync();
    expect(restored.punchStreak.current).toBe(42);
    expect(restored.punchStreak.longest).toBe(60);
    expect(restored.completeDays.total).toBe(120);
    expect(restored.unlocked).toMatchObject({ 'ponto-ofensiva-30': 111, 'ponto-marco-100': 222 });
    // persistiu de volta no local
    expect(mockStorageSet).toHaveBeenCalledWith(
      expect.objectContaining({
        [ACHIEVEMENTS_KEY]: expect.objectContaining({ punchStreak: expect.objectContaining({ current: 42 }) }),
      }),
    );
  });

  it('sem backup no sync → devolve o local intacto, sem regravar', async () => {
    mockStorageGet.mockResolvedValue({ [ACHIEVEMENTS_KEY]: { ...createInitialState(), completeDays: { total: 9 } } });
    mockSyncGet.mockResolvedValue({}); // nada no sync
    mockStorageSet.mockClear();

    const r = await restoreAchievementsFromSync();
    expect(r.completeDays.total).toBe(9);
    expect(mockStorageSet).not.toHaveBeenCalled();
  });

  it('nunca REGRIDE: mantém o maior de cada lado e a união dos selos', async () => {
    mockStorageGet.mockResolvedValue({
      [ACHIEVEMENTS_KEY]: { ...createInitialState(), completeDays: { total: 200 }, unlocked: { a: 1 } },
    });
    mockSyncGet.mockResolvedValue({
      [ACHIEVEMENTS_KEY]: {
        ...createInitialState(),
        completeDays: { total: 50 },
        punchStreak: withStreak({ longest: 90 }),
        unlocked: { b: 2 },
      },
    });

    const r = await restoreAchievementsFromSync();
    expect(r.completeDays.total).toBe(200); // maior do local
    expect(r.punchStreak.longest).toBe(90); // maior do sync
    expect(r.unlocked).toMatchObject({ a: 1, b: 2 }); // união
  });

  it('restoreAchievementsIfEnabled roda a restauração quando a feature está ligada', async () => {
    mockStorageGet.mockResolvedValue({});
    mockSyncGet.mockResolvedValue({
      [ACHIEVEMENTS_KEY]: { ...createInitialState(), completeDays: { total: 5 } },
    });
    mockStorageSet.mockClear();
    await restoreAchievementsIfEnabled();
    expect(mockStorageSet).toHaveBeenCalledWith(
      expect.objectContaining({ [ACHIEVEMENTS_KEY]: expect.objectContaining({ completeDays: { total: 5 } }) }),
    );
  });
});
