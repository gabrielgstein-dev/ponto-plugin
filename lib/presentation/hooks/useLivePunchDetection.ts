import { useEffect } from 'react';
import { ENABLE_SENIOR_INTEGRATION } from '../../domain/build-flags';

/** Mensagem que pede ao background uma detecção imediata (throttled lá). */
export const PANEL_ACTIVE_DETECT = 'PANEL_ACTIVE_DETECT';

/**
 * No build Senior/Insi o ponto é batido FORA do plugin (no Senior), então o
 * `pontoState` só atualiza quando a detecção roda (alarme de 10 min). Isso fazia
 * a ofensiva "só contar ao reabrir".
 *
 * Aqui, sempre que o painel abre ou volta ao foco, pedimos uma detecção ao
 * background. O `pontoState` atualiza na hora e o pipeline de conquista (que já
 * reage ao vivo à mudança de `pontoState`) conta a ofensiva imediatamente.
 *
 * No build manual (Punchy) a batida já é gravada na hora (manualPunches) e conta
 * ao vivo — por isso isto é gated por ENABLE_SENIOR_INTEGRATION.
 */
export function useLivePunchDetection(): void {
  useEffect(() => {
    if (!ENABLE_SENIOR_INTEGRATION) return;
    const ping = () => {
      try {
        void chrome.runtime.sendMessage({ type: PANEL_ACTIVE_DETECT })?.catch?.(() => {});
      } catch {
        /* sem background disponível — ignora */
      }
    };
    ping(); // ao abrir o painel
    const onVisible = () => {
      if (document.visibilityState === 'visible') ping();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', ping);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', ping);
    };
  }, []);
}
