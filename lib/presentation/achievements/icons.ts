// Ícones de gamificação — Lucide (MIT, sem atribuição), inline como SVG
// (o card é self-contained; CSP bloqueia CDN). Markup interno de um viewBox
// 24x24, traço em currentColor. Fonte: https://lucide.dev
import { SELOS_BY_ID, TRILHA_BY_SELO_ID } from '../../domain/achievements/registry';

/** Markup interno (paths) de cada ícone Lucide 24x24, por chave. */
export const LUCIDE: Record<string, string> = {
  flame:
    '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  star:
    '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  medal:
    '<path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/><path d="M12 18v-2h-.5"/>',
  award:
    '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  trophy:
    '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  gem:
    '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>',
  sparkles:
    '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>',
  crown:
    '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
  timer:
    '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
  alarmClock:
    '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M6.38 18.7 4 21"/><path d="M17.64 18.67 20 21"/>',
  badgeCheck:
    '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>',
  calendarCheck:
    '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  circleCheck:
    '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  trendingUp:
    '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  clipboardCheck:
    '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  target:
    '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  fingerprint:
    '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>',
  clock:
    '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  messageCircle:
    '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  pencil:
    '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
};

/** Markup do ícone de um selo (via seu iconKey; fallback: target). */
export function iconSvgForSelo(seloId: string): string {
  const key = SELOS_BY_ID[seloId]?.iconKey ?? 'target';
  return LUCIDE[key] ?? LUCIDE.target;
}

/**
 * Escala de cor de prestígio por tier (posição na trilha): bronze → prata →
 * ouro → esmeralda → turquesa → safira → ametista → rosa lendário. Legível em
 * tema claro e escuro. Dá "vida" e reforça a sensação de subir de nível.
 */
export const TIER_COLORS = [
  '#a56b30', // bronze
  '#7f8b99', // prata
  '#cf9a1e', // ouro
  '#1f9d63', // esmeralda
  '#128fa0', // turquesa
  '#2f6fe0', // safira
  '#9152dd', // ametista
  '#d64d8a', // rosa lendário
];

/** Índice (0-based) do selo dentro da sua trilha. -1 se desconhecido. */
export function tierIndexForSelo(seloId: string): number {
  const trilha = TRILHA_BY_SELO_ID[seloId];
  return trilha ? trilha.selos.findIndex((s) => s.id === seloId) : -1;
}

/** Cor do tier de um selo (pela posição dentro da sua trilha). */
export function tierColorForSelo(seloId: string): string {
  const idx = tierIndexForSelo(seloId);
  return TIER_COLORS[Math.min(Math.max(idx, 0), TIER_COLORS.length - 1)];
}

export type TierTreatment = 'flat' | 'medal' | 'glass' | 'radiant' | 'legendary';

/**
 * Tratamento visual progressivo:
 *  - tier 1-2: chapado suave
 *  - tier 3:   medalha metálica (chapado, dourado — a cor do tier 3 é ouro)
 *  - tier 4:   vidro fosco com reflexo varrendo (estilo popup do Insi X)
 *  - tier 5-6: resplandecente (glow + aura + purpurina)
 *  - tier 7+:  lendário (resplandecente + halo de energia girando)
 */
export function tierTreatment(seloId: string): TierTreatment {
  const idx = tierIndexForSelo(seloId);
  if (idx >= 6) return 'legendary';
  if (idx >= 4) return 'radiant';
  if (idx === 3) return 'glass';
  if (idx === 2) return 'medal';
  return 'flat';
}
