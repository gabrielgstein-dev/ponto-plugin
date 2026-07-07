import { getGpAssertion } from './gp-auth';
import { parseGpResponse } from './gp-provider';
import { GP_API_BASE } from './constants';
import { padZero } from '../../../domain/time-utils';

/**
 * Busca os batimentos de ontem no gestaoponto (GP). Antes essa lógica vivia no
 * hook useYesterdayPunches, na camada de presentation, importando primitivas GP
 * soltas do #company. Agora é adapter da empresa Meta, exposto pelo descriptor
 * como getYesterdayPunches().
 */
export async function getYesterdayPunches(): Promise<string[]> {
  const auth = await getGpAssertion();
  if (!auth?.assertion || !auth.colaboradorId) return [];

  const stored = await chrome.storage.local.get(['gestaoPontoCodigoCalculo']);
  const codigoCalculo = auth.codigoCalculo || stored.gestaoPontoCodigoCalculo;

  const d = new Date();
  d.setDate(d.getDate() - 1);
  const ds = `${d.getFullYear()}-${padZero(d.getMonth() + 1)}-${padZero(d.getDate())}`;

  let url = `${GP_API_BASE}acertoPontoColaboradorPeriodo/colaborador/${auth.colaboradorId}?dataInicial=${ds}&dataFinal=${ds}&orderby=-dataApuracao`;
  if (codigoCalculo) url += `&codigoCalculo=${codigoCalculo}`;

  try {
    const r = await fetch(url, {
      headers: { 'Accept': 'application/json', 'assertion': auth.assertion, 'zone-offset': String(new Date().getTimezoneOffset()) },
    });
    if (!r.ok) return [];
    const json = await r.json();
    return parseGpResponse(json);
  } catch (_) {
    return [];
  }
}
