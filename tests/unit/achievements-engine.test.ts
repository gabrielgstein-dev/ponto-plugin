import { describe, it, expect } from 'vitest';
import {
  createInitialState,
  onDayComplete,
  onRollover,
  onDayFilled,
  isOnTime,
  onInsiXResponded,
  onPerfectPeriodClose,
  onTimesheetPeriodClose,
  onTimesheetEntryFilled,
  markOffDay,
  unmarkOffDay,
  syncUnlocks,
  expectedWorkdays,
  isWorkday,
  FREEZE_CAP,
} from '../../lib/domain/achievements/engine';
import { TRILHAS, activeTrilhas } from '../../lib/domain/achievements/registry';
import type { DayContext } from '../../lib/domain/achievements/types';

const ctx: DayContext = { offDays: [], weekdaysOnly: true };

// 2026-01-05 = segunda. Semana: 05 Seg, 06 Ter, 07 Qua, 08 Qui, 09 Sex, 10/11 fds.
function completeMany(dates: string[]) {
  let s = createInitialState();
  for (const d of dates) s = onDayComplete(s, d, ctx);
  return s;
}

describe('helpers de data', () => {
  it('isWorkday exclui fim de semana e folgas', () => {
    expect(isWorkday('2026-01-05', ctx)).toBe(true); // seg
    expect(isWorkday('2026-01-10', ctx)).toBe(false); // sáb
    expect(isWorkday('2026-01-11', ctx)).toBe(false); // dom
    expect(isWorkday('2026-01-06', { offDays: ['2026-01-06'], weekdaysOnly: true })).toBe(false);
  });

  it('expectedWorkdays pula fds e é vazio sem baseline', () => {
    expect(expectedWorkdays(null, '2026-01-09', ctx)).toEqual([]);
    expect(expectedWorkdays('2026-01-05', '2026-01-08', ctx)).toEqual(['2026-01-06', '2026-01-07', '2026-01-08']);
    // sexta -> segunda não gera falta (só fds no meio)
    expect(expectedWorkdays('2026-01-09', '2026-01-11', ctx)).toEqual([]);
  });
});

describe('ofensiva de ponto', () => {
  it('conta dias úteis consecutivos e ignora fim de semana', () => {
    const s = completeMany(['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-12']);
    expect(s.punchStreak.current).toBe(6);
    expect(s.punchStreak.longest).toBe(6);
    expect(s.completeDays.total).toBe(6);
  });

  it('é idempotente para o mesmo dia', () => {
    let s = completeMany(['2026-01-05']);
    s = onDayComplete(s, '2026-01-05', ctx);
    expect(s.punchStreak.current).toBe(1);
    expect(s.completeDays.total).toBe(1);
  });

  it('ganha +1 freeze a cada 7 dias completos, com teto', () => {
    const week1 = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-12', '2026-01-13'];
    let s = completeMany(week1);
    expect(s.punchStreak.current).toBe(7);
    expect(s.punchStreak.freezes).toBe(1);
    expect(s.punchStreak.freezeProgress).toBe(0);

    const more = ['2026-01-14', '2026-01-15', '2026-01-16', '2026-01-19', '2026-01-20', '2026-01-21', '2026-01-22'];
    for (const d of more) s = onDayComplete(s, d, ctx);
    expect(s.punchStreak.current).toBe(14);
    expect(s.punchStreak.freezes).toBe(FREEZE_CAP); // 2, não 3
  });

  it('freeze absorve um dia esquecido e preserva a ofensiva', () => {
    let s = completeMany(['2026-01-05']);
    s = { ...s, punchStreak: { ...s.punchStreak, freezes: 1 } };
    // pula 01-06 (ter), completa 01-07 (qua)
    s = onDayComplete(s, '2026-01-07', ctx);
    expect(s.punchStreak.current).toBe(2);
    expect(s.punchStreak.freezes).toBe(0);
    expect(s.perfectPeriod.currentClean).toBe(false); // mês sujou
  });

  it('sem freeze, faltar quebra a ofensiva', () => {
    let s = completeMany(['2026-01-05']);
    s = onDayComplete(s, '2026-01-07', ctx); // pulou 01-06 sem freeze
    expect(s.punchStreak.current).toBe(1); // reiniciou
    expect(s.perfectPeriod.currentClean).toBe(false);
  });

  it('preenchimento retroativo conta no acumulado mas não infla a ofensiva', () => {
    let s = completeMany(['2026-01-07']);
    s = onDayComplete(s, '2026-01-05', ctx); // dia passado
    expect(s.punchStreak.current).toBe(1);
    expect(s.completeDays.total).toBe(2);
  });
});

describe('virada do dia', () => {
  it('primeira virada só ancora, sem penalizar', () => {
    const s = onRollover(createInitialState(), '2026-01-06', ctx);
    expect(s.punchStreak.lastEvalDate).toBe('2026-01-05');
    expect(s.punchStreak.current).toBe(0);
  });

  it('não penaliza atravessar o fim de semana', () => {
    let s = completeMany(['2026-01-09']); // sexta
    s = onRollover(s, '2026-01-12', ctx); // segunda
    expect(s.punchStreak.current).toBe(1);
    expect(s.punchStreak.lastEvalDate).toBe('2026-01-11');
  });

  it('faltas sem freeze quebram na virada', () => {
    let s = completeMany(['2026-01-05']);
    s = onRollover(s, '2026-01-08', ctx); // pulou 06 e 07
    expect(s.punchStreak.current).toBe(0);
    expect(s.perfectPeriod.currentClean).toBe(false);
  });

  it('freezes cobrem múltiplas faltas na virada', () => {
    let s = completeMany(['2026-01-05']);
    s = { ...s, punchStreak: { ...s.punchStreak, current: 1, freezes: 2 } };
    s = onRollover(s, '2026-01-08', ctx); // 2 faltas, 2 freezes
    expect(s.punchStreak.current).toBe(1);
    expect(s.punchStreak.freezes).toBe(0);
  });
});

describe('pontualidade (≤24h)', () => {
  it('on-time = preenchido até o fim do dia seguinte', () => {
    const dia = '2026-01-05';
    expect(isOnTime(dia, new Date(2026, 0, 5, 18).getTime())).toBe(true); // mesmo dia
    expect(isOnTime(dia, new Date(2026, 0, 6, 23).getTime())).toBe(true); // dia seguinte
    expect(isOnTime(dia, new Date(2026, 0, 7, 0).getTime())).toBe(false); // estourou
  });

  it('conta streak de dias preenchidos no prazo', () => {
    let s = createInitialState();
    s = onDayFilled(s, '2026-01-05', new Date(2026, 0, 5, 20).getTime(), ctx);
    s = onDayFilled(s, '2026-01-06', new Date(2026, 0, 6, 20).getTime(), ctx);
    expect(s.punctuality.current).toBe(2);
  });

  it('atraso zera a pontualidade', () => {
    let s = createInitialState();
    s = onDayFilled(s, '2026-01-05', new Date(2026, 0, 5, 20).getTime(), ctx);
    s = onDayFilled(s, '2026-01-06', new Date(2026, 0, 9, 20).getTime(), ctx); // tarde
    expect(s.punctuality.current).toBe(0);
  });
});

describe('Insi X (semanal)', () => {
  it('semanas consecutivas incrementam', () => {
    let s = createInitialState();
    s = onInsiXResponded(s, new Date(2026, 0, 7)); // qua
    s = onInsiXResponded(s, new Date(2026, 0, 14)); // qua seguinte
    expect(s.insiX.current).toBe(2);
    expect(s.insiX.total).toBe(2);
  });

  it('pular semana reinicia', () => {
    let s = createInitialState();
    s = onInsiXResponded(s, new Date(2026, 0, 7));
    s = onInsiXResponded(s, new Date(2026, 0, 28)); // 3 semanas depois
    expect(s.insiX.current).toBe(1);
    expect(s.insiX.total).toBe(2);
  });

  it('duas respostas na mesma semana contam uma vez', () => {
    let s = createInitialState();
    s = onInsiXResponded(s, new Date(2026, 0, 6)); // ter
    s = onInsiXResponded(s, new Date(2026, 0, 8)); // qui, mesma semana ISO
    expect(s.insiX.total).toBe(1);
  });

  it('responder na terça conta como adiantado', () => {
    let s = createInitialState();
    s = onInsiXResponded(s, new Date(2026, 0, 6)); // ter
    s = onInsiXResponded(s, new Date(2026, 0, 13)); // ter seguinte
    expect(s.insiX.earlyCurrent).toBe(2);
  });
});

describe('períodos', () => {
  it('período limpo vira perfeito e acumula', () => {
    let s = createInitialState();
    s = onPerfectPeriodClose(s);
    s = onPerfectPeriodClose(s);
    expect(s.perfectPeriod.current).toBe(2);
    expect(s.perfectPeriod.total).toBe(2);
    expect(s.perfectPeriod.currentClean).toBe(true);
  });

  it('período sujo zera consecutivo mas não o acumulado', () => {
    let s = createInitialState();
    s = onPerfectPeriodClose(s); // total 1
    s = { ...s, perfectPeriod: { ...s.perfectPeriod, currentClean: false } };
    s = onPerfectPeriodClose(s);
    expect(s.perfectPeriod.current).toBe(0);
    expect(s.perfectPeriod.total).toBe(1);
  });

  it('timesheet zerado e contador de apontamentos', () => {
    let s = createInitialState();
    s = onTimesheetPeriodClose(s, true);
    s = onTimesheetEntryFilled(s);
    s = onTimesheetEntryFilled(s);
    expect(s.tsZero.current).toBe(1);
    expect(s.tsEntries.total).toBe(2);
  });
});

describe('folga manual', () => {
  it('marca/desmarca e vira dia não-esperado', () => {
    let s = createInitialState();
    s = markOffDay(s, '2026-01-06');
    expect(s.offDays).toContain('2026-01-06');
    expect(isWorkday('2026-01-06', { offDays: s.offDays, weekdaysOnly: true })).toBe(false);
    s = unmarkOffDay(s, '2026-01-06');
    expect(s.offDays).not.toContain('2026-01-06');
  });

  it('folga no meio não quebra a ofensiva', () => {
    const off: DayContext = { offDays: ['2026-01-06'], weekdaysOnly: true };
    let s = onDayComplete(createInitialState(), '2026-01-05', off);
    s = onDayComplete(s, '2026-01-07', off); // 06 é folga
    expect(s.punchStreak.current).toBe(2);
  });
});

describe('desbloqueio de selos', () => {
  it('desbloqueia ao atingir o marco e é idempotente', () => {
    let s = createInitialState();
    s = { ...s, punchStreak: { ...s.punchStreak, longest: 7 } };
    const r1 = syncUnlocks(s, TRILHAS, 1000);
    expect(r1.newlyUnlocked).toEqual(['ponto-ofensiva-3', 'ponto-ofensiva-7']);
    expect(r1.state.unlocked['ponto-ofensiva-7']).toBe(1000);

    const r2 = syncUnlocks(r1.state, TRILHAS, 2000);
    expect(r2.newlyUnlocked).toEqual([]);
    expect(r2.state).toBe(r1.state); // sem mudança
  });

  it('selo permanece mesmo se a ofensiva cair depois', () => {
    let s = createInitialState();
    s = { ...s, punchStreak: { ...s.punchStreak, current: 3, longest: 3 } };
    s = syncUnlocks(s, TRILHAS, 1000).state;
    s = { ...s, punchStreak: { ...s.punchStreak, current: 0 } }; // quebrou
    const r = syncUnlocks(s, TRILHAS, 2000);
    expect(r.newlyUnlocked).toEqual([]);
    expect(r.state.unlocked['ponto-ofensiva-3']).toBe(1000);
  });
});

describe('registro de trilhas', () => {
  it('todos os ids de selo são únicos', () => {
    const ids = TRILHAS.flatMap((t) => t.selos.map((sl) => sl.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('marcos de cada trilha são estritamente crescentes', () => {
    for (const t of TRILHAS) {
      const marcos = t.selos.map((sl) => sl.marco);
      const sorted = [...marcos].sort((a, b) => a - b);
      expect(marcos).toEqual(sorted);
      expect(new Set(marcos).size).toBe(marcos.length);
    }
  });

  it('activeTrilhas: ponto é universal; insiX/timesheet gated por meta', () => {
    const punchy = activeTrilhas({ ENABLE_MANUAL_PUNCH: true, ENABLE_META_TIMESHEET: false });
    expect(punchy.some((t) => t.id === 'ponto-ofensiva')).toBe(true);
    expect(punchy.some((t) => t.buildFlag === 'ENABLE_META_TIMESHEET')).toBe(false);

    const insi = activeTrilhas({ ENABLE_MANUAL_PUNCH: false, ENABLE_META_TIMESHEET: true });
    expect(insi.some((t) => t.id === 'ponto-ofensiva')).toBe(true); // ponto também no Insi
    expect(insi.some((t) => t.buildFlag === 'ENABLE_META_TIMESHEET')).toBe(true);

    // sem nenhuma flag, só as trilhas universais (ponto) aparecem
    const none = activeTrilhas({ ENABLE_MANUAL_PUNCH: false, ENABLE_META_TIMESHEET: false });
    expect(none.length).toBeGreaterThan(0);
    expect(none.every((t) => t.buildFlag === undefined)).toBe(true);
  });
});
