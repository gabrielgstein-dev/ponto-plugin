import type { IPunchProvider, IAuthProvider, IPunchRegistrar } from '../../domain/interfaces';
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

// Modo manual não registra ponto por API — o usuário digita na extensão. O
// write-path é inerte, mas exportado pra satisfazer o contrato `#company`.
export function getAuthProviders(): IAuthProvider[] {
  return [];
}

export function getPunchRegistrar(): IPunchRegistrar | null {
  return null;
}

export async function injectPunchLocally(_time: string): Promise<void> {
  // no-op: sem plataforma externa pra refletir.
}

export const company: CompanyDescriptor = {
  id: 'manual',
  getPunchProviders,
  getTimesheetProvider: () => null,
  getAuthProviders,
  getPunchRegistrar,
  injectPunchLocally,
};
