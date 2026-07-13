// Testes RIGOROSOS das duas invariantes críticas da gamificação:
//   (1) NUNCA dar uma conquista sem o usuário ter atingido o marco.
//   (2) NUNCA deixar de dar uma conquista que foi realmente atingida.
// A invariante central é: para toda trilha, um selo está desbloqueado
// SE E SOMENTE SE valueOf(state) >= marco. Como valueOf é sempre monotônico
// (longest/total), essa igualdade tem que valer após todo syncUnlocks.

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Liga as duas famílias de trilhas (ponto + timesheet/insiX) para todos os
// selos poderem participar dos testes de integração via manager.
vi.mock('../../lib/domain/build-flags', () => ({
  ENABLE_MANUAL_PUNCH: true,
  ENABLE_META_TIMESHEET: true,
}));

import * as engine from '../../lib/domain/achievements/engine';
import { createInitialState, syncUnlocks } from '../../lib/domain/achievements/engine';
import { TRILHAS } from '../../lib/domain/achievements/registry';
import type { AchievementsState, DayContext } from '../../lib/domain/achievements/types';
import type { PunchState } from '../../lib/domain/types';
import {
  recordDayComplete,
  recordRollover,
  recordTimesheetEntryFilled,
} from '../../lib/application/achievements-manager';
import {
  onManualPunchesChanged,
  onPontoStateChanged,
  onDailyRollover,
  PONTO_PERIOD_KEY,
} from '../../lib/application/achievements-triggers';
import { ACHIEVEMENTS_KEY } from '../../lib/application/achievements-store';
import { mockStorageGet, mockStorageSet } from '../setup/chrome-mock';

const NO_MISS_CTX: DayContext = { offDays: [], weekdaysOnly: false };

// ── Invariante central ─────────────────────────────────────────────────────
function deservedSet(state: AchievementsState): Set<string> {
  const set = new Set<string>();
  for (const t of TRILHAS) {
    const v = t.valueOf(state);
    for (const selo of t.selos) if (v >= selo.marco) set.add(selo.id);
  }
  return set;
}

function assertUnlockedEqualsDeserved(state: AchievementsState, label = ''): void {
  const deserved = deservedSet(state);
  const unlocked = new Set(Object.keys(state.unlocked));
  for (const id of unlocked) {
    expect(deserved.has(id), `${label} :: DEU SEM MERECER → ${id}`).toBe(true);
  }
  for (const id of deserved) {
    expect(unlocked.has(id), `${label} :: DEIXOU DE DAR → ${id}`).toBe(true);
  }
}

// Estado onde valueOf(trilha) === v, com as demais trilhas em 0.
const init = createInitialState();
const SETTERS: Record<string, (v: number) => AchievementsState> = {
  'ponto-ofensiva': (v) => ({ ...createInitialState(), punchStreak: { ...init.punchStreak, longest: v } }),
  'ponto-marcos': (v) => ({ ...createInitialState(), completeDays: { total: v } }),
  'ponto-pontualidade': (v) => ({ ...createInitialState(), punctuality: { ...init.punctuality, longest: v } }),
  'ponto-periodo-perfeito': (v) => ({ ...createInitialState(), perfectPeriod: { ...init.perfectPeriod, longest: v } }),
  'insix-em-dia': (v) => ({ ...createInitialState(), insiX: { ...init.insiX, longest: v } }),
  'ts-em-dia': (v) => ({ ...createInitialState(), tsZero: { ...init.tsZero, longest: v } }),
  'ts-apontador': (v) => ({ ...createInitialState(), tsEntries: { total: v } }),
};

describe('invariante de desbloqueio — fronteira exata por selo', () => {
  it('toda trilha tem um setter no teste (novo selo/trilha força atualizar)', () => {
    for (const t of TRILHAS) {
      expect(SETTERS[t.id], `sem setter pra trilha ${t.id} — atualize o teste`).toBeTruthy();
    }
  });

  it('cada selo destrava EXATAMENTE no marco: marco-1 não; marco sim', () => {
    for (const t of TRILHAS) {
      const setter = SETTERS[t.id];
      for (const selo of t.selos) {
        const below = syncUnlocks(setter(selo.marco - 1), TRILHAS, 1).state;
        expect(
          below.unlocked[selo.id],
          `${selo.id} destravou com valor ${selo.marco - 1} (< marco ${selo.marco}) — DEU SEM MERECER`,
        ).toBeUndefined();

        const at = syncUnlocks(setter(selo.marco), TRILHAS, 1).state;
        expect(
          at.unlocked[selo.id],
          `${selo.id} NÃO destravou com valor == marco ${selo.marco} — DEIXOU DE DAR`,
        ).toBeTypeOf('number');
      }
    }
  });

  it('para qualquer valor, o conjunto destravado == exatamente os merecidos', () => {
    for (const t of TRILHAS) {
      const setter = SETTERS[t.id];
      const marks = t.selos.flatMap((s) => [s.marco - 1, s.marco, s.marco + 1]);
      for (const v of [0, 1, ...marks, 1_000_000]) {
        if (v < 0) continue;
        const synced = syncUnlocks(setter(v), TRILHAS, 1).state;
        assertUnlockedEqualsDeserved(synced, `${t.id}@${v}`);
      }
    }
  });

  it('multi-cross: saltar direto pra um valor alto destrava TODOS os selos ≤ valor de uma vez', () => {
    const of = TRILHAS.find((t) => t.id === 'ponto-ofensiva')!;
    const top = of.selos[of.selos.length - 1].marco;
    const res = syncUnlocks(SETTERS['ponto-ofensiva'](top), TRILHAS, 1);
    for (const selo of of.selos) expect(res.state.unlocked[selo.id]).toBeTypeOf('number');
    expect(res.newlyUnlocked.length).toBe(of.selos.length); // todos numa passada
  });

  it('trilhas são isoladas: encher uma não destrava selo de outra', () => {
    const synced = syncUnlocks(SETTERS['ponto-ofensiva'](1_000_000), TRILHAS, 1).state;
    const ofIds = new Set(TRILHAS.find((t) => t.id === 'ponto-ofensiva')!.selos.map((s) => s.id));
    for (const id of Object.keys(synced.unlocked)) {
      expect(ofIds.has(id), `${id} destravou sem ser da ofensiva`).toBe(true);
    }
  });
});

describe('permanência — medalha conquistada nunca some', () => {
  it('syncUnlocks NÃO remove selo mesmo se a ofensiva cair (usa longest)', () => {
    let s = syncUnlocks(
      { ...createInitialState(), punchStreak: { ...init.punchStreak, current: 30, longest: 30 } },
      TRILHAS,
      1,
    ).state;
    expect(s.unlocked['ponto-ofensiva-30']).toBeTypeOf('number');
    s = { ...s, punchStreak: { ...s.punchStreak, current: 0 } }; // quebrou; longest fica 30
    s = syncUnlocks(s, TRILHAS, 2).state;
    expect(s.unlocked['ponto-ofensiva-30'], 'medalha sumiu após quebrar a ofensiva').toBeTypeOf('number');
  });

  it('syncUnlocks nunca apaga um desbloqueio, mesmo com valor forçado abaixo do marco', () => {
    let s = syncUnlocks(SETTERS['ponto-marcos'](100), TRILHAS, 1).state;
    expect(s.unlocked['ponto-marco-100']).toBeTypeOf('number');
    s = syncUnlocks({ ...s, completeDays: { total: 0 } }, TRILHAS, 2).state;
    expect(s.unlocked['ponto-marco-100']).toBeTypeOf('number');
  });
});

describe('não dar sem merecer — o VALOR reflete a realidade (sem inflar)', () => {
  it('freeze preserva a ofensiva mas não adiciona dia: longest = dias realmente completos', () => {
    let s = createInitialState();
    let d = '2026-03-02';
    for (let i = 0; i < 8; i++) {
      s = engine.onDayComplete(s, d, NO_MISS_CTX);
      d = engine.addDays(d, 1);
    }
    expect(s.punchStreak.longest).toBe(8);
    expect(s.punchStreak.freezes).toBe(1); // ganhou 1 freeze no 7º
    d = engine.addDays(d, 1); // PULA um dia (não completa)
    s = engine.onDayComplete(s, d, NO_MISS_CTX); // freeze cobre a falta
    expect(s.punchStreak.freezes).toBe(0); // consumiu o freeze
    expect(s.punchStreak.current).toBe(9);
    expect(s.punchStreak.longest).toBe(9);
    // 9 = 8 dias completos + 1 completado depois. O dia pulado NÃO virou dia.
    expect(s.completeDays.total).toBe(9);
  });

  it('sem freeze, faltar quebra a ofensiva (não mantém streak sem merecer)', () => {
    let s = createInitialState();
    s = engine.onDayComplete(s, '2026-03-02', NO_MISS_CTX); // current 1
    // pula 1 dia sem ter freeze → quebra
    s = engine.onDayComplete(s, '2026-03-04', NO_MISS_CTX);
    expect(s.punchStreak.current).toBe(1); // reiniciou (não virou 2)
    expect(s.punchStreak.longest).toBe(1);
  });

  it('preenchimento retroativo conta 1 no acumulado e NÃO mexe na ofensiva', () => {
    let s = createInitialState();
    s = engine.onDayComplete(s, '2026-04-10', NO_MISS_CTX);
    const streakBefore = s.punchStreak;
    s = engine.onDayComplete(s, '2026-04-05', NO_MISS_CTX); // retroativo (5 < 10)
    expect(s.completeDays.total).toBe(2);
    expect(s.punchStreak).toEqual(streakBefore); // ofensiva intacta
  });

  it('a MESMA data (== última) é idempotente: não conta duas vezes', () => {
    let s = createInitialState();
    s = engine.onDayComplete(s, '2026-04-10', NO_MISS_CTX);
    s = engine.onDayComplete(s, '2026-04-10', NO_MISS_CTX);
    expect(s.completeDays.total).toBe(1);
    expect(s.punchStreak.current).toBe(1);
  });

  it('período só vira perfeito se ficou LIMPO (falta/freeze suja e zera o consecutivo)', () => {
    let s = createInitialState();
    s = engine.onPerfectPeriodClose(s); // limpo → 1
    expect(s.perfectPeriod.total).toBe(1);
    s = { ...s, perfectPeriod: { ...s.perfectPeriod, currentClean: false } }; // sujou
    s = engine.onPerfectPeriodClose(s); // sujo → NÃO conta
    expect(s.perfectPeriod.total).toBe(1);
    expect(s.perfectPeriod.current).toBe(0);
  });
});

describe('LIMITAÇÃO do motor documentada (a proteção real é no app)', () => {
  it('repetir uma data retroativa ANTIGA conta 2x — motor é agregado, não deduplica', () => {
    let s = createInitialState();
    s = engine.onDayComplete(s, '2026-04-10', NO_MISS_CTX); // last = 10
    s = engine.onDayComplete(s, '2026-04-05', NO_MISS_CTX); // retro → total 2
    s = engine.onDayComplete(s, '2026-04-05', NO_MISS_CTX); // retro REPETIDO (5 != last 10)
    expect(s.completeDays.total).toBe(3); // por isso o app precisa reportar cada data 1x
  });
});

describe('fuzz determinístico — invariante global após CADA evento', () => {
  // PRNG semeado (mulberry32): reprodutível, sem Math.random solto.
  function mulberry32(a: number): () => number {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it('nenhuma sequência aleatória de eventos viola "desbloqueado ⟺ merecido"', () => {
    for (const seed of [1, 7, 42, 1337, 99999]) {
      const rnd = mulberry32(seed);
      const ri = (n: number) => Math.floor(rnd() * n);
      let s = createInitialState();
      let cursor = '2026-01-01';
      let tick = 1;

      for (let step = 0; step < 700; step++) {
        const ctx: DayContext = { offDays: s.offDays, weekdaysOnly: rnd() < 0.5 };
        switch (ri(9)) {
          case 0: // completar (avança o cursor)
            cursor = engine.addDays(cursor, 1 + ri(3));
            s = engine.onDayComplete(s, cursor, ctx);
            break;
          case 1: // completar retroativo
            s = engine.onDayComplete(s, engine.addDays(cursor, -(1 + ri(5))), ctx);
            break;
          case 2: // virada do dia
            cursor = engine.addDays(cursor, 1 + ri(4));
            s = engine.onRollover(s, cursor, ctx);
            break;
          case 3: { // preencher (pontualidade)
            const ts = engine.parseDate(engine.addDays(cursor, ri(3))).getTime();
            s = engine.onDayFilled(s, cursor, ts, ctx);
            break;
          }
          case 4: { // Insi X respondido
            const dt = engine.parseDate(cursor);
            s = engine.onInsiXResponded(s, new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + step));
            break;
          }
          case 5:
            s = engine.onPerfectPeriodClose(s);
            break;
          case 6:
            s = engine.onTimesheetPeriodClose(s, rnd() < 0.7);
            break;
          case 7:
            s = engine.onTimesheetEntryFilled(s);
            break;
          case 8: { // folga on/off
            const off = engine.addDays(cursor, ri(3));
            s = rnd() < 0.5 ? engine.markOffDay(s, off) : engine.unmarkOffDay(s, off);
            break;
          }
        }
        s = syncUnlocks(s, TRILHAS, tick++).state; // manager sincroniza após cada evento
        assertUnlockedEqualsDeserved(s, `seed=${seed} step=${step}`);
      }
    }
  });
});

describe('integração (manager/triggers) — dedup na aplicação', () => {
  let store: Record<string, unknown>;
  beforeEach(() => {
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
  });
  const achv = () => store[ACHIEVEMENTS_KEY] as AchievementsState;

  it('mesmo dia completado 2x conta 1 (idempotência via lastCompleteDate)', async () => {
    await recordDayComplete('2026-05-05');
    await recordDayComplete('2026-05-05');
    expect(achv().completeDays.total).toBe(1);
    expect(achv().punchStreak.current).toBe(1);
  });

  it('onPontoStateChanged: completar→incompletar→completar no mesmo dia conta 1', async () => {
    const inc = { entrada: '08:00' } as PunchState;
    const comp = { entrada: '08:00', almoco: '12:00', volta: '13:00', saida: '17:00' } as PunchState;
    const now = new Date(2026, 4, 6, 18, 0, 0);
    await onPontoStateChanged(inc, comp, now); // transição → conta
    await onPontoStateChanged(comp, comp, now); // já completo → no-op
    await onPontoStateChanged(inc, comp, now); // "flap" recompleta mesma data → idempotente
    expect(achv().completeDays.total).toBe(1);
  });

  it('onManualPunchesChanged: reprocessar o MESMO mapa não conta de novo', async () => {
    const full = { '2026-05-07': ['08:00', '12:00', '13:00', '17:00'] };
    await onManualPunchesChanged({}, full, 1_700_000_000_000); // conta 1
    await onManualPunchesChanged(full, full, 1_700_000_000_000); // sem transição → nada
    expect(achv().completeDays.total).toBe(1);
  });

  it('recordTimesheetEntryFilled: cada chamada = 1 apontamento (dedup é upstream no tsMutationTs)', async () => {
    await recordTimesheetEntryFilled();
    await recordTimesheetEntryFilled();
    expect(achv().tsEntries.total).toBe(2);
  });

  it('fechamento de período: virar 2x no mesmo período fecha 1 vez só', async () => {
    store[PONTO_PERIOD_KEY] = '1900-01-01'; // período antigo → primeira virada fecha
    const now = new Date(2026, 5, 15, 0, 5, 0);
    await onDailyRollover(now);
    await onDailyRollover(now);
    expect(achv().perfectPeriod.total).toBe(1); // fechou exatamente 1x
  });

  // 2026-05-01 sex · 05-02 sáb · 05-03 dom · 05-04 seg (verificado)
  it('fim de semana NÃO zera a ofensiva (weekdaysOnly=true, o default)', async () => {
    await recordDayComplete('2026-05-01'); // sexta completa
    expect(achv().punchStreak.current).toBe(1);
    // viradas de sáb, dom e seg de manhã (ainda sem bater) — sábado/domingo não são esperados
    await recordRollover('2026-05-02'); // sábado
    await recordRollover('2026-05-03'); // domingo
    await recordRollover('2026-05-04'); // segunda de manhã
    expect(achv().punchStreak.current, 'o fim de semana zerou a ofensiva').toBe(1);
    // completa segunda → sexta→segunda é contíguo (fds não conta) → vira 2
    await recordDayComplete('2026-05-04');
    expect(achv().punchStreak.current).toBe(2);
  });

  it('faltar num DIA ÚTIL (terça) SIM quebra — o fds não é desculpa universal', async () => {
    await recordDayComplete('2026-05-04'); // segunda
    await recordRollover('2026-05-05'); // terça de manhã (ainda não bateu → só ancora)
    await recordRollover('2026-05-06'); // quarta → terça virou falta (dia útil, sem freeze)
    expect(achv().punchStreak.current).toBe(0);
  });

  it('multi-cross via manager: pular pra 100 dias destrava 1/10/30/50/100 e nada acima', async () => {
    store[ACHIEVEMENTS_KEY] = { ...createInitialState(), completeDays: { total: 99 } };
    await recordDayComplete('2026-06-01'); // total → 100
    const u = achv().unlocked;
    for (const id of ['ponto-marco-1', 'ponto-marco-10', 'ponto-marco-30', 'ponto-marco-50', 'ponto-marco-100']) {
      expect(u[id], `${id} deveria ter destravado em 100 dias`).toBeTypeOf('number');
    }
    expect(u['ponto-marco-250'], 'ponto-marco-250 destravou sem merecer (só 100 dias)').toBeUndefined();
    expect(u['ponto-ofensiva-3'], 'ofensiva destravou sem ter streak').toBeUndefined();
  });
});
