// Throttle da detecção disparada pelo painel (abrir/focar). Evita martelar o
// backgroundDetect quando o usuário alterna foco várias vezes seguidas.
// Estado de módulo (o service worker é único). Puro o suficiente pra testar
// passando `now` explícito.

export const PANEL_DETECT_MIN_GAP_MS = 15_000;

// -Infinity = "nunca rodou" (a 1ª chamada sempre passa, independente de `now`).
let lastRun = -Infinity;

/** True (e marca) se já passou o intervalo mínimo desde a última detecção. */
export function shouldRunPanelDetect(now: number): boolean {
  if (now - lastRun < PANEL_DETECT_MIN_GAP_MS) return false;
  lastRun = now;
  return true;
}

/** Reset pra testes determinísticos. */
export function resetPanelDetectThrottle(): void {
  lastRun = -Infinity;
}
