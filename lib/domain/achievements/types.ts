// Gamificação — modelo de estado e registro declarativo de trilhas.
// Ver docs/gamificacao.md. Todo o estado é agregado próprio (o histórico de
// batidas é podado a 7 dias, então nunca dá pra recalcular streak dele).

/** Ofensiva diária com rede de freeze (ex.: ofensiva de ponto). */
export interface StreakState {
  current: number;
  longest: number;
  /** Última data que CONTOU pra ofensiva ('YYYY-MM-DD'). */
  lastCompleteDate: string | null;
  /** Última data cujas faltas já foram avaliadas ('YYYY-MM-DD'). */
  lastEvalDate: string | null;
  freezes: number;
  /** Dias completos acumulados desde o último freeze ganho. */
  freezeProgress: number;
}

/** Ofensiva de pontualidade (preencher o dia dentro de 24h). */
export interface PunctualityState {
  current: number;
  longest: number;
  lastOnTimeDate: string | null;
}

/** Ofensiva por período (Período Perfeito, Timesheet zerado). */
export interface PeriodicStreakState {
  /** Períodos limpos consecutivos. */
  current: number;
  longest: number;
  /** Acumulado — nunca zera. */
  total: number;
  /** O período aberto ainda está limpo? Vira false no 1º deslize. */
  currentClean: boolean;
}

/** Ofensiva semanal (Insi X). */
export interface WeeklyStreakState {
  current: number;
  longest: number;
  total: number;
  lastWeekKey: string | null;
  /** Semanas consecutivas respondendo adiantado (terça). */
  earlyCurrent: number;
  earlyLongest: number;
}

/** Contador cumulativo puro — nunca zera. */
export interface CounterState {
  total: number;
}

export interface AchievementsState {
  version: number;
  // Ponto (Punchy)
  punchStreak: StreakState;
  punctuality: PunctualityState;
  perfectPeriod: PeriodicStreakState;
  completeDays: CounterState;
  // Insi X (semanal)
  insiX: WeeklyStreakState;
  // Timesheet (Insi)
  tsZero: PeriodicStreakState;
  tsEntries: CounterState;
  // Comum
  unlocked: Record<string, number>; // seloId -> timestamp de desbloqueio
  offDays: string[]; // 'YYYY-MM-DD' feriado/ponte marcado pelo usuário
}

export const ACHIEVEMENTS_VERSION = 1;

/** Contexto de dia útil para o cálculo de faltas. */
export interface DayContext {
  offDays: string[];
  weekdaysOnly: boolean;
}

// ---- Registro declarativo de trilhas -------------------------------------

export type TrilhaTipo = 'streak' | 'punctuality' | 'periodic' | 'weekly' | 'counter';
export type TrilhaCadencia = 'diaria' | 'semanal' | 'periodo';
export type TrilhaBuildFlag = 'ENABLE_MANUAL_PUNCH' | 'ENABLE_META_TIMESHEET';

export interface Selo {
  /** Único no catálogo inteiro. */
  id: string;
  marco: number;
  nome: string;
  icone: string; // emoji (fallback/legado)
  /** Chave do ícone Lucide (escala de prestígio por tier). Ver icons.ts. */
  iconKey: string;
}

export interface Trilha {
  id: string;
  nome: string;
  tipo: TrilhaTipo;
  cadencia: TrilhaCadencia;
  /**
   * Flag de build que ativa esta trilha. Ausente = universal (ponto existe
   * nos dois builds: manual no Punchy, Senior no Insi). ts/insiX → meta.
   */
  buildFlag?: TrilhaBuildFlag;
  /** Valor monotônico da trilha usado para desbloqueio de selos. */
  valueOf: (s: AchievementsState) => number;
  selos: Selo[];
}
