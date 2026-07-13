// Registro declarativo de trilhas e selos. Adicionar um selo = editar este
// arquivo, não o motor. Cada trilha declara a flag de build que a ativa
// (ausente = universal, ponto existe nos dois builds). O iconKey (Lucide) é o
// MESMO em toda a trilha — o ícone identifica a conquista; o tier é dado pela
// cor/tratamento (bronze→ouro→vidro→glória). Ver icons.ts.

import type { AchievementsState, Selo, Trilha } from './types';

export const TRILHAS: Trilha[] = [
  // 🟢 Ponto (universal: manual no Punchy, Senior no Insi) -----------------
  {
    id: 'ponto-ofensiva',
    nome: 'Ofensiva de ponto',
    tipo: 'streak',
    cadencia: 'diaria',
    valueOf: (s: AchievementsState) => s.punchStreak.longest,
    selos: [
      { id: 'ponto-ofensiva-3', marco: 3, nome: 'Esquentando', icone: '🔥', iconKey: 'flame' },
      { id: 'ponto-ofensiva-7', marco: 7, nome: 'Uma semana', icone: '🔥', iconKey: 'flame' },
      { id: 'ponto-ofensiva-14', marco: 14, nome: 'Duas semanas', icone: '🔥', iconKey: 'flame' },
      { id: 'ponto-ofensiva-30', marco: 30, nome: 'Um mês', icone: '🔥', iconKey: 'flame' },
      { id: 'ponto-ofensiva-60', marco: 60, nome: 'Dois meses', icone: '🔥', iconKey: 'flame' },
      { id: 'ponto-ofensiva-100', marco: 100, nome: 'Centurião', icone: '🔥', iconKey: 'flame' },
      { id: 'ponto-ofensiva-180', marco: 180, nome: 'Meio ano', icone: '🔥', iconKey: 'flame' },
      { id: 'ponto-ofensiva-365', marco: 365, nome: 'Um ano de fogo', icone: '🔥', iconKey: 'flame' },
    ],
  },
  {
    id: 'ponto-marcos',
    nome: 'Batidas certinhas',
    tipo: 'counter',
    cadencia: 'diaria',
    valueOf: (s: AchievementsState) => s.completeDays.total,
    selos: [
      { id: 'ponto-marco-1', marco: 1, nome: 'Primeiro dia perfeito', icone: '🫆', iconKey: 'fingerprint' },
      { id: 'ponto-marco-10', marco: 10, nome: '10 dias completos', icone: '🫆', iconKey: 'fingerprint' },
      { id: 'ponto-marco-30', marco: 30, nome: '30 dias completos', icone: '🫆', iconKey: 'fingerprint' },
      { id: 'ponto-marco-50', marco: 50, nome: '50 dias completos', icone: '🫆', iconKey: 'fingerprint' },
      { id: 'ponto-marco-100', marco: 100, nome: '100 dias completos', icone: '🫆', iconKey: 'fingerprint' },
      { id: 'ponto-marco-250', marco: 250, nome: '250 dias completos', icone: '🫆', iconKey: 'fingerprint' },
      { id: 'ponto-marco-500', marco: 500, nome: '500 dias completos', icone: '🫆', iconKey: 'fingerprint' },
      { id: 'ponto-marco-1000', marco: 1000, nome: 'Mil dias completos', icone: '🫆', iconKey: 'fingerprint' },
    ],
  },
  {
    id: 'ponto-pontualidade',
    nome: 'Pontualidade',
    tipo: 'punctuality',
    cadencia: 'diaria',
    valueOf: (s: AchievementsState) => s.punctuality.longest,
    selos: [
      { id: 'ponto-pontual-3', marco: 3, nome: 'Começando certo', icone: '⏰', iconKey: 'clock' },
      { id: 'ponto-pontual-5', marco: 5, nome: 'Em dia', icone: '⏰', iconKey: 'clock' },
      { id: 'ponto-pontual-10', marco: 10, nome: 'Dez em ponto', icone: '⏰', iconKey: 'clock' },
      { id: 'ponto-pontual-15', marco: 15, nome: 'Sempre em dia', icone: '⏰', iconKey: 'clock' },
      { id: 'ponto-pontual-30', marco: 30, nome: 'Relógio suíço', icone: '⏰', iconKey: 'clock' },
      { id: 'ponto-pontual-60', marco: 60, nome: 'Impecável', icone: '⏰', iconKey: 'clock' },
      { id: 'ponto-pontual-120', marco: 120, nome: 'Cronômetro humano', icone: '⏰', iconKey: 'clock' },
      { id: 'ponto-pontual-250', marco: 250, nome: 'Pontualidade lendária', icone: '⏰', iconKey: 'clock' },
    ],
  },
  {
    id: 'ponto-periodo-perfeito',
    nome: 'Período Perfeito',
    tipo: 'periodic',
    cadencia: 'periodo',
    valueOf: (s: AchievementsState) => s.perfectPeriod.longest,
    selos: [
      { id: 'ponto-perfeito-1', marco: 1, nome: 'Mês Perfeito', icone: '🗓️', iconKey: 'calendarCheck' },
      { id: 'ponto-perfeito-3', marco: 3, nome: 'Trimestre Perfeito', icone: '🗓️', iconKey: 'calendarCheck' },
      { id: 'ponto-perfeito-6', marco: 6, nome: 'Semestre Perfeito', icone: '🗓️', iconKey: 'calendarCheck' },
      { id: 'ponto-perfeito-12', marco: 12, nome: 'Ano Perfeito', icone: '🗓️', iconKey: 'calendarCheck' },
      { id: 'ponto-perfeito-18', marco: 18, nome: 'Ano e meio impecável', icone: '🗓️', iconKey: 'calendarCheck' },
      { id: 'ponto-perfeito-24', marco: 24, nome: 'Bicampeão', icone: '🗓️', iconKey: 'calendarCheck' },
      { id: 'ponto-perfeito-36', marco: 36, nome: 'Tricampeão', icone: '🗓️', iconKey: 'calendarCheck' },
      { id: 'ponto-perfeito-48', marco: 48, nome: 'Tetracampeão', icone: '🗓️', iconKey: 'calendarCheck' },
    ],
  },

  // 🔵 Insi / Insi X — só o streak semanal (respostas são anônimas; não
  // contamos nem expomos histórico/horário de resposta) --------------------
  {
    id: 'insix-em-dia',
    nome: 'Insi X em dia',
    tipo: 'weekly',
    cadencia: 'semanal',
    buildFlag: 'ENABLE_META_TIMESHEET',
    valueOf: (s: AchievementsState) => s.insiX.longest,
    selos: [
      { id: 'insix-2', marco: 2, nome: 'Duas semanas', icone: '💬', iconKey: 'messageCircle' },
      { id: 'insix-4', marco: 4, nome: 'Um mês de Insi X', icone: '💬', iconKey: 'messageCircle' },
      { id: 'insix-8', marco: 8, nome: 'Dois meses', icone: '💬', iconKey: 'messageCircle' },
      { id: 'insix-12', marco: 12, nome: 'Um trimestre', icone: '💬', iconKey: 'messageCircle' },
      { id: 'insix-26', marco: 26, nome: 'Meio ano', icone: '💬', iconKey: 'messageCircle' },
      { id: 'insix-39', marco: 39, nome: 'Três trimestres', icone: '💬', iconKey: 'messageCircle' },
      { id: 'insix-52', marco: 52, nome: 'Um ano respondendo', icone: '💬', iconKey: 'messageCircle' },
      { id: 'insix-104', marco: 104, nome: 'Dois anos de Insi X', icone: '💬', iconKey: 'messageCircle' },
    ],
  },

  // 🔵 Insi / Timesheet ----------------------------------------------------
  {
    id: 'ts-em-dia',
    nome: 'Timesheet em dia',
    tipo: 'periodic',
    cadencia: 'periodo',
    buildFlag: 'ENABLE_META_TIMESHEET',
    valueOf: (s: AchievementsState) => s.tsZero.longest,
    selos: [
      { id: 'ts-zero-1', marco: 1, nome: 'Primeiro zerado', icone: '📋', iconKey: 'clipboardCheck' },
      { id: 'ts-zero-2', marco: 2, nome: 'Dois períodos zerados', icone: '📋', iconKey: 'clipboardCheck' },
      { id: 'ts-zero-3', marco: 3, nome: 'Trimestre zerado', icone: '📋', iconKey: 'clipboardCheck' },
      { id: 'ts-zero-6', marco: 6, nome: 'Semestre zerado', icone: '📋', iconKey: 'clipboardCheck' },
      { id: 'ts-zero-9', marco: 9, nome: 'Nove zerados', icone: '📋', iconKey: 'clipboardCheck' },
      { id: 'ts-zero-12', marco: 12, nome: 'Ano zerado', icone: '📋', iconKey: 'clipboardCheck' },
      { id: 'ts-zero-18', marco: 18, nome: 'Ano e meio zerado', icone: '📋', iconKey: 'clipboardCheck' },
      { id: 'ts-zero-24', marco: 24, nome: 'Dois anos zerados', icone: '📋', iconKey: 'clipboardCheck' },
    ],
  },
  {
    id: 'ts-apontador',
    nome: 'Apontador',
    tipo: 'counter',
    cadencia: 'periodo',
    buildFlag: 'ENABLE_META_TIMESHEET',
    valueOf: (s: AchievementsState) => s.tsEntries.total,
    selos: [
      { id: 'ts-apont-1', marco: 1, nome: 'Primeiro apontamento', icone: '✏️', iconKey: 'pencil' },
      { id: 'ts-apont-10', marco: 10, nome: '10 apontamentos', icone: '✏️', iconKey: 'pencil' },
      { id: 'ts-apont-25', marco: 25, nome: '25 apontamentos', icone: '✏️', iconKey: 'pencil' },
      { id: 'ts-apont-50', marco: 50, nome: '50 apontamentos', icone: '✏️', iconKey: 'pencil' },
      { id: 'ts-apont-100', marco: 100, nome: '100 apontamentos', icone: '✏️', iconKey: 'pencil' },
      { id: 'ts-apont-250', marco: 250, nome: '250 apontamentos', icone: '✏️', iconKey: 'pencil' },
      { id: 'ts-apont-500', marco: 500, nome: '500 apontamentos', icone: '✏️', iconKey: 'pencil' },
      { id: 'ts-apont-1000', marco: 1000, nome: 'Mil apontamentos', icone: '✏️', iconKey: 'pencil' },
    ],
  },
];

/** Trilhas ativas para o build corrente. Sem buildFlag = universal (ponto). */
export function activeTrilhas(flags: Record<string, boolean>): Trilha[] {
  return TRILHAS.filter((t) => t.buildFlag === undefined || flags[t.buildFlag]);
}

/** Lookup de selo por id (para celebração e UI). */
export const SELOS_BY_ID: Record<string, Selo> = Object.fromEntries(
  TRILHAS.flatMap((t) => t.selos.map((s) => [s.id, s])),
);

/** Trilha dona de cada selo. */
export const TRILHA_BY_SELO_ID: Record<string, Trilha> = Object.fromEntries(
  TRILHAS.flatMap((t) => t.selos.map((s) => [s.id, t])),
);
