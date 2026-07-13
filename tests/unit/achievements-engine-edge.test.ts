import { describe, it, expect } from 'vitest';
import {
  createInitialState,
  onDayComplete,
  onRollover,
  onInsiXResponded,
  onPerfectPeriodClose,
  markOffDay,
  unmarkOffDay,
  syncUnlocks,
} from '../../lib/domain/achievements/engine';
import { TRILHAS } from '../../lib/domain/achievements/registry';
import type { DayContext } from '../../lib/domain/achievements/types';

const ctx: DayContext = { offDays: [], weekdaysOnly: true };

describe('freeze — caminhos alternativos', () => {
  it('freezes insuficientes: 2 faltas com 1 freeze quebra a ofensiva', () => {
    let s = onDayComplete(createInitialState(), '2026-01-05', ctx); // seg, current 1
    s = { ...s, punchStreak: { ...s.punchStreak, freezes: 1 } };
    // completa quinta 01-08, pulando ter(06) e qua(07): 2 faltas, só 1 freeze
    s = onDayComplete(s, '2026-01-08', ctx);
    expect(s.punchStreak.current).toBe(1); // quebrou e recomeçou
    expect(s.punchStreak.freezes).toBe(0);
  });
});

describe('weekdaysOnly=false — fim de semana conta como esperado', () => {
  it('faltar no sábado quebra a ofensiva', () => {
    const c: DayContext = { offDays: [], weekdaysOnly: false };
    let s = onDayComplete(createInitialState(), '2026-01-09', c); // sexta
    // domingo 01-11 sem bater sábado 01-10 → sábado é falta
    s = onDayComplete(s, '2026-01-11', c);
    expect(s.punchStreak.current).toBe(1); // quebrou (sábado faltou)
  });
});

describe('folga manual', () => {
  it('markOffDay é idempotente e mantém ordenado; unmarkOffDay ausente é no-op', () => {
    let s = markOffDay(createInitialState(), '2026-01-07');
    s = markOffDay(s, '2026-01-05');
    s = markOffDay(s, '2026-01-07'); // idempotente
    expect(s.offDays).toEqual(['2026-01-05', '2026-01-07']);
    const same = unmarkOffDay(s, '2026-12-31'); // ausente
    expect(same).toBe(s);
  });
});

describe('Insi X — reset de "adiantado"', () => {
  it('responder na quarta zera earlyCurrent; terça seguinte reinicia em 1', () => {
    let s = onInsiXResponded(createInitialState(), new Date(2026, 0, 6)); // ter → early 1
    expect(s.insiX.earlyCurrent).toBe(1);
    s = onInsiXResponded(s, new Date(2026, 0, 14)); // qua seguinte → não é early
    expect(s.insiX.earlyCurrent).toBe(0);
    expect(s.insiX.current).toBe(2); // ofensiva semanal segue
  });

  it('gap de semanas zera earlyCurrent mesmo respondendo na terça', () => {
    let s = onInsiXResponded(createInitialState(), new Date(2026, 0, 6)); // ter
    s = onInsiXResponded(s, new Date(2026, 0, 27)); // ter, 3 semanas depois → gap
    expect(s.insiX.earlyCurrent).toBe(1); // reiniciou
    expect(s.insiX.current).toBe(1);
  });
});

describe('Período Perfeito — longest preservado', () => {
  it('longest não regride quando o consecutivo zera', () => {
    let s = createInitialState();
    s = onPerfectPeriodClose(s); // 1
    s = onPerfectPeriodClose(s); // 2
    s = { ...s, perfectPeriod: { ...s.perfectPeriod, currentClean: false } };
    s = onPerfectPeriodClose(s); // suja → current 0
    expect(s.perfectPeriod.current).toBe(0);
    expect(s.perfectPeriod.longest).toBe(2);
    expect(s.perfectPeriod.total).toBe(2);
  });
});

describe('syncUnlocks — múltiplas trilhas numa passada', () => {
  it('desbloqueia selos de trilhas diferentes ao mesmo tempo', () => {
    let s = createInitialState();
    s = { ...s, punchStreak: { ...s.punchStreak, longest: 3 }, completeDays: { total: 10 } };
    const { newlyUnlocked } = syncUnlocks(s, TRILHAS, 123);
    expect(newlyUnlocked).toContain('ponto-ofensiva-3');
    expect(newlyUnlocked).toContain('ponto-marco-10');
  });

  it('não desbloqueia nada em estado zerado', () => {
    const { newlyUnlocked, state } = syncUnlocks(createInitialState(), TRILHAS, 1);
    expect(newlyUnlocked).toEqual([]);
    expect(state).toEqual(createInitialState());
  });
});

describe('onRollover — sem baseline não penaliza', () => {
  it('rollover com lastEvalDate nulo apenas ancora', () => {
    const s = onRollover(createInitialState(), '2026-01-20', ctx);
    expect(s.punchStreak.current).toBe(0);
    expect(s.punchStreak.lastEvalDate).toBe('2026-01-19');
  });
});
