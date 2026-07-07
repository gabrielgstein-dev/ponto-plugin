import type { IPunchProvider } from '../../domain/interfaces';
import type { CompanyDescriptor, ProviderContext } from '../../domain/company';
import { ManualPunchProvider } from './manual-punch-provider';

/**
 * Empresa "manual": sem backend. O usuário registra os batimentos na própria
 * extensão (ManualPunchProvider lê de chrome.storage.local). Serve de
 * referência do mínimo que uma empresa precisa implementar.
 *
 * NOTA: este módulo ainda não exporta todos os símbolos nomeados que os
 * call-sites importam de `#company/providers` (COMPANY_NAME, checkAuthStatus,
 * getGpAssertion, etc.). Enquanto esses imports não forem migrados para o
 * descriptor, o build com ACTIVE_COMPANY='manual' não resolve — o modo manual
 * roda hoje via flags (ENABLE_MANUAL_PUNCH) sobre o bundle meta. Completar isso
 * é um passo posterior da generalização.
 */
export function getPunchProviders(_ctx: ProviderContext): IPunchProvider[] {
  return [new ManualPunchProvider()];
}

export const company: CompanyDescriptor = {
  id: 'manual',
  getPunchProviders,
  getTimesheetProvider: () => null,
};
