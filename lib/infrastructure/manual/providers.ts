import type { IPunchProvider, IAuthProvider, IPunchRegistrar } from '../../domain/interfaces';
import type { CompanyDescriptor, ProviderContext } from '../../domain/company';
import { ManualPunchProvider } from './manual-punch-provider';

/**
 * Empresa "manual": sem backend. O usuário registra os batimentos na própria
 * extensão (ManualPunchProvider lê de chrome.storage.local). Serve de
 * referência do mínimo que uma empresa precisa implementar.
 *
 * Este módulo satisfaz o contrato inteiro do `#company`: os consumidores só
 * importam `company` e os factories (getPunchProviders/getAuthProviders/
 * getPunchRegistrar/injectPunchLocally). As capacidades externas (timesheet,
 * histórico GP, batimentos de ontem) são métodos OPCIONAIS do descriptor que
 * o manual simplesmente omite — logo o build com ACTIVE_COMPANY='manual'
 * resolve sem nenhum símbolo Senior/GP.
 */
export function getPunchProviders(_ctx: ProviderContext): IPunchProvider[] {
  return [new ManualPunchProvider()];
}

// ManualPunchProvider lê direto do storage — não há cache pra invalidar.
export function resetProviderCaches(): void {
  // no-op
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
  name: 'Manual',
  // Sem plataforma externa: sem login, sem deep link, sem auth. Sempre "ok".
  authStorageKeys: [],
  checkAuthStatus: async () => true,
  getPunchProviders,
  resetProviderCaches,
  getTimesheetProvider: () => null,
  getAuthProviders,
  getPunchRegistrar,
  injectPunchLocally,
};
